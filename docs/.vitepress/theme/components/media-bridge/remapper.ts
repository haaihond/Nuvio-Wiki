import type { BridgeScope, CanonicalBundle, EpisodeRef, MediaRef, ServiceId, SyncScopes } from './core.ts'
import {
  parseNuvioContentId,
  remapperEpisodeCatalog,
  type BridgeConnection
} from './legacy-providers.ts'
import type { MediaBridgePreviewPlan } from './planner.ts'
import { mapLimit, requestBridgeJson, retryBridgeOperation } from './transport.ts'

type Kind = 'movie' | 'show' | 'episode'
interface Reference {
  namespace: string
  id: string
  kind: Kind
  order?: 'native' | 'aired'
  catalog?: 'anime' | 'movies' | 'tv'
  episodeType?: 'R'
  season?: number
  episode?: number
}

const reasons = {
  ambiguous: 'Conflicting identities.',
  partial: 'Only a related title or part of this episode is covered.',
  multipart: 'This maps to several videos; watch state cannot be split safely.',
  not_found: 'No matching identity in the mapping database.',
  unavailable: 'The mapping could not be verified.',
  unsafe: 'Incomplete, excluded or untrusted evidence.',
  expired: 'The mapping has expired.',
  unsupported: 'No supported public ID with a known numbering scheme.',
  catalog: 'The exact video was not found uniquely in the destination catalog.'
}
type Decision =
  | { status: 'resolved'; contentId: string; videoId?: string; expiry: number | null }
  | { status: keyof typeof reasons }

export type RemapperMatch =
  | { status: 'mapped'; media: MediaRef; reason: string }
  | { status: 'unresolved' | 'ambiguous'; reason: string }

export interface RemapperReview {
  revision: number
  expiry: number | null
  signature: string
}

const unavailable = 'Remapper is unavailable. Try again or choose standard matching and preview again.'
const changed = 'Remapper results changed or expired. Review a new preview before syncing.'
const isRevision = (value: unknown): value is number => Number.isSafeInteger(value) && Number(value) >= 0
const seasonNumber = (n: unknown) => Number.isInteger(n) && Number(n) >= 0 && Number(n) <= 100000
const episodeNumber = (n: unknown) => Number.isInteger(n) && Number(n) >= 1 && Number(n) <= 1000000

function decimal(value: unknown): string | undefined {
  if (typeof value !== 'string' && !Number.isSafeInteger(value)) return
  const digits = String(value).trim().replace(/^0+(?=\d)/, '')
  return /^[1-9]\d{0,31}$/.test(digits) ? digits : undefined
}

// Explicit allowlist, never a MediaRef or connection on the wire. In particular,
// a public show ID is not proof its episodes follow a private server's order.
export function remapperReferences(service: ServiceId, scope: BridgeScope, media: MediaRef): Reference[] {
  const { ids, season, episode, videoId, simklSource } = media
  const refs: Reference[] = []
  const imdb = /^tt\d{1,32}$/.test(ids.imdb || '') ? ids.imdb : undefined
  const trakt = service === 'trakt' ? decimal(ids.trakt) : undefined
  const simkl = service === 'simkl' && simklSource ? decimal(ids.simkl) : undefined
  const hasEpisode = season !== undefined || episode !== undefined || !!videoId || media.absoluteEpisode !== undefined
  const kind = media.kind === 'movie' ? 'movie' : hasEpisode && scope !== 'library' ? 'episode' : 'show'
  if (kind !== 'episode') {
    if (kind === 'show' && scope === 'progress') return []
    if (trakt) refs.push({ namespace: 'trakt', id: trakt, kind })
    if (simkl && simklSource && (simklSource.catalog === 'anime'
      || (kind === 'movie') === (simklSource.catalog === 'movies'))) {
      refs.push({
        namespace: 'simkl', id: simkl, kind, catalog: simklSource.catalog,
        ...(simklSource.catalog === 'anime' && kind !== 'movie' ? { order: 'native', episodeType: 'R' } : {})
      })
    }
    const kitsu = /^kitsu:([1-9]\d{0,31})$/.exec(ids.stremio || '')
    if (kitsu && kind === 'show') return [{ namespace: 'kitsu', id: kitsu[1], kind, order: 'native' }]
    // A linked TV parent does not establish whole-anime equivalence.
    if (simklSource?.catalog === 'anime') return refs
    if (imdb) refs.push({ namespace: 'imdb', id: imdb, kind })
    if (!refs.length) {
      for (const namespace of ['tmdb', 'tvdb'] as const) {
        const id = decimal(ids[namespace])
        if (id) refs.push({ namespace, id, kind })
      }
    }
    return refs
  }

  if (service === 'trakt') {
    // Trakt exports include both the episode entity ID and the parent show
    // coordinates. Check both when present, without treating one as the other.
    const entity = /^(trakt|tvdb|tmdb):([1-9]\d{0,31})$/.exec(videoId || '')
    if (entity) refs.push({ namespace: entity[1], id: entity[2], kind })
    if (trakt && seasonNumber(season) && episodeNumber(episode)) {
      refs.push({ namespace: 'trakt', id: trakt, kind, season, episode, order: 'aired' })
    }
  } else if (service === 'simkl' && simkl && simklSource && episodeNumber(simklSource.episode)) {
    if (simklSource.catalog === 'anime') {
      refs.push({
        namespace: 'simkl', id: simkl, kind, catalog: 'anime', order: 'native',
        episode: simklSource.episode, episodeType: 'R'
      })
    } else if (simklSource.catalog === 'tv' && seasonNumber(simklSource.season)) {
      refs.push({
        namespace: 'simkl', id: simkl, kind, catalog: 'tv', order: 'aired',
        season: simklSource.season, episode: simklSource.episode
      })
    }
  } else if (service === 'stremio' || service === 'nuvio') {
    const native = /^kitsu:([1-9]\d{0,31}):([1-9]\d{0,5}|1000000)$/.exec(videoId || '')
    if (native && ids.stremio === 'kitsu:' + native[1] && (season === undefined || season === 1)
      && (episode === undefined || episode === Number(native[2]))) {
      refs.push({ namespace: 'kitsu', id: native[1], kind, order: 'native', episode: Number(native[2]) })
    } else if (service === 'stremio' && imdb && ids.stremio === imdb
      && seasonNumber(season) && episodeNumber(episode) && videoId === imdb + ':' + season + ':' + episode) {
      // pullStremio decodes these against the actual Cinemeta video list.
      refs.push({ namespace: 'imdb', id: imdb, kind, order: 'aired', season, episode })
    }
  }
  return refs
}

async function request(body?: { target: ServiceId; sources: Reference[] }) {
  try {
    const { data } = await retryBridgeOperation(() => requestBridgeJson('/api/trakt/remapper', {
      mode: 'same-origin', credentials: 'omit', cache: 'no-store', redirect: 'error',
      referrerPolicy: 'no-referrer', timeoutMs: body ? 52000 : 8000,
      ...(body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    }), {
      // Respect the service's one-minute window for large imports. Never
      // spin or silently drop a page when it cannot be checked.
      retries: 1,
      shouldRetry: error => {
        const delay = Number(error?.headers?.get('retry-after'))
        return error?.status === 429 && Number.isInteger(delay) && delay > 0 && delay <= 60
      }
    })
    return data
  } catch (error: any) {
    if (error?.status === 429) throw new Error('Remapper is busy. Wait a minute before previewing again.')
    throw new Error(unavailable)
  }
}

export async function remapperStatus(): Promise<number | null> {
  const data = await request()
  if (data?.enabled === false) return null
  if (data?.enabled !== true || !isRevision(data.revision)) throw new Error(unavailable)
  return data.revision
}

function checkedDecision(result: any, kind: Kind): Decision {
  if (typeof result?.status === 'string' && Object.hasOwn(reasons, result.status)) return { status: result.status }
  if (result?.status !== 'resolved') throw new Error(unavailable)
  const { contentId, videoId, expiry } = result
  const kitsu = /^kitsu:[1-9]\d{0,31}$/.test(contentId)
  if (typeof contentId !== 'string' || (!kitsu && !/^tt\d{1,32}$/.test(contentId))) throw new Error(unavailable)
  if (kind === 'episode') {
    if (typeof videoId !== 'string' || !videoId.startsWith(contentId + ':')) throw new Error(unavailable)
    const suffix = videoId.slice(contentId.length + 1)
    if (!(kitsu ? /^[1-9]\d{0,6}$/ : /^(0|[1-9]\d{0,5}):[1-9]\d{0,6}$/).test(suffix)) throw new Error(unavailable)
  } else if (kind === 'movie' ? kitsu || videoId !== contentId : videoId !== undefined) throw new Error(unavailable)
  if (expiry !== null && (!Number.isSafeInteger(expiry) || expiry <= Date.now())) return { status: 'expired' }
  return { status: 'resolved', contentId, videoId, expiry }
}

function combine(decisions: Decision[]): Decision {
  const found = decisions.filter(d => d.status !== 'not_found')
  const blocked = found.find(d => d.status !== 'resolved')
  if (blocked) return blocked
  const first = found[0]
  if (!first || first.status !== 'resolved') return { status: decisions.length ? 'not_found' : 'unsupported' }
  if (found.some(d => d.status !== 'resolved' || d.contentId !== first.contentId || d.videoId !== first.videoId)) {
    return { status: 'ambiguous' }
  }
  return first
}

function skip(status: keyof typeof reasons): RemapperMatch {
  return { status: status === 'ambiguous' ? 'ambiguous' : 'unresolved', reason: 'Remapper: ' + reasons[status] }
}

type Catalog = Map<string, EpisodeRef | null>

export async function resolveRemapper(options: {
  source: CanonicalBundle
  service: ServiceId
  destination: BridgeConnection
  scopes: SyncScopes
  log: (message: string) => void
  catalog?: typeof remapperEpisodeCatalog
}) {
  const { source, service, destination, scopes, log, catalog = remapperEpisodeCatalog } = options
  const target = destination.service
  if (target !== 'nuvio' && target !== 'stremio') throw new Error('Remapper needs a Nuvio or Stremio destination.')
  const unique = new Map<string, Reference>()
  const groups: string[][] = []
  for (const scope of ['history', 'progress', 'library'] as const) {
    if (!scopes[scope]) continue
    for (const { media } of source[scope]) {
      const refs = remapperReferences(service, scope, media)
      if (!refs.length) continue
      groups.push(refs.map(ref => {
        const key = JSON.stringify(ref)
        unique.set(key, ref)
        return key
      }))
    }
  }

  const decisions = new Map<string, Decision>()
  const entries = [...unique.entries()]
  const catalogs = new Map<string, Catalog>()
  let revision: number | null = null
  let expiry: number | null = null
  for (let offset = 0; offset < entries.length; offset += 50) {
    const batch = entries.slice(offset, offset + 50)
    const data = await request({ target, sources: batch.map(([, ref]) => ref) })
    if (!isRevision(data?.revision) || !Array.isArray(data.results) || data.results.length !== batch.length) {
      throw new Error(unavailable)
    }
    if (revision !== null && revision !== data.revision) throw new Error(changed)
    revision = data.revision
    for (const [index, [key, ref]] of batch.entries()) {
      const result = checkedDecision(data.results[index], ref.kind)
      decisions.set(key, result)
      if (result.status === 'resolved' && result.expiry !== null) expiry = Math.min(expiry ?? Infinity, result.expiry)
    }
    log('Remapper checked ' + decisions.size + '/' + entries.length + ' unique public IDs.')
  }
  revision ??= await remapperStatus()
  if (revision === null) throw new Error(unavailable)
  // A conflict must not trigger lookups against either candidate's add-ons.
  const lookup = (keys: string[]) => combine(keys.map(key => decisions.get(key) || { status: 'unsafe' }))
  for (const keys of groups) {
    const result = lookup(keys)
    if (result.status !== 'resolved' || catalogs.has(result.contentId)) continue
    if (unique.get(keys[0])?.kind === 'episode' || result.contentId.startsWith('kitsu:')) {
      catalogs.set(result.contentId, new Map())
    }
  }
  await mapLimit([...catalogs], 5, async ([id, byVideo]) => {
    const episodes = await catalog(destination, id)
    const coordinates = new Map<string, string>()
    for (const episode of episodes) {
      const video = episode.videoId
      if (!video?.startsWith(id + ':') || !seasonNumber(episode.season) || !episodeNumber(episode.episode)) continue
      const coordinate = episode.season + ':' + episode.episode
      const previous = coordinates.get(coordinate)
      if (previous) byVideo.set(previous, null)
      coordinates.set(coordinate, video)
      byVideo.set(video, previous || byVideo.has(video) ? null : episode)
    }
    for (const [video, episode] of byVideo) if (!episode) byVideo.delete(video)
  })
  if (expiry !== null && expiry <= Date.now()) throw new Error(changed)

  function match(media: MediaRef, scope: BridgeScope): RemapperMatch {
    const refs = remapperReferences(service, scope, media)
    const result = lookup(refs.map(ref => JSON.stringify(ref)))
    if (result.status !== 'resolved') return skip(result.status)
    const { contentId, videoId } = result
    const videos = catalogs.get(contentId)
    const episode = videoId && media.kind === 'series' ? videos?.get(videoId) : undefined
    if (contentId.startsWith('kitsu:') && !videos?.size) return skip('catalog')
    if (media.kind === 'series' && videoId && (!episode ||
      (contentId.startsWith('tt') && videoId !== contentId + ':' + episode.season + ':' + episode.episode))) {
      return skip('catalog')
    }
    // Carry only the proven destination identity into dedupe, writes and
    // verification. Source aliases must never become cleanup/delete keys.
    return {
      status: 'mapped',
      reason: 'Remapper: ' + (videoId || contentId),
      media: {
        kind: media.kind, title: media.title, year: media.year, genres: media.genres,
        ids: parseNuvioContentId(contentId), destinationContentId: contentId,
        remapperVerified: true, videoId,
        ...(episode && {
          season: episode.season, episode: episode.episode, episodeTitle: episode.title || media.episodeTitle,
          destinationEpisodeRemapped: true
        })
      }
    }
  }

  return { match, revision, expiry }
}

export function remapperReview(plan: MediaBridgePreviewPlan, revision: number, expiry: number | null): RemapperReview {
  const signature = JSON.stringify(plan.rows.map(row => [
    row.scope, row.sourceKey, row.targetKey, row.outcome, row.media.destinationContentId, row.media.videoId
  ]))
  return { revision, expiry, signature }
}

export async function assertRemapperReview(reviewed?: RemapperReview, fresh?: RemapperReview) {
  if (!reviewed || !fresh || reviewed.revision !== fresh.revision || reviewed.signature !== fresh.signature
    || await remapperStatus() !== fresh.revision
    || (reviewed.expiry !== null && reviewed.expiry <= Date.now())
    || (fresh.expiry !== null && fresh.expiry <= Date.now())) throw new Error(changed)
}
