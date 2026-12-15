import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import {
  SERVICE_DEFINITIONS,
  SERVICE_IDS,
  createEmptyBundle,
  type CanonicalBundle,
  type MediaRef,
  type ServiceId,
  type SyncScopes
} from './mediaBridgeCore.ts'
import {
  createMediaBridgeEngine,
  type MediaBridgeEngineInput
} from './media-bridge/engine.ts'
import type {
  ProviderAdapter,
  ProviderWriteResult,
  WriteReceipt
} from './media-bridge/contracts.ts'
import type { BridgeConnection } from './mediaBridgeProviders.ts'

const ALL_SCOPES: SyncScopes = { history: true, progress: true, library: true }

function connection(
  service: ServiceId,
  slot: BridgeConnection['slot'],
  accountId = `${slot}-${service}`
): BridgeConnection {
  return {
    slot,
    service,
    accountId,
    profileId: service === 'nuvio' ? (slot === 'source' ? 1 : 2) : undefined,
    serverId: service === 'plex' || service === 'jellyfin' ? `${slot}-server` : undefined,
    credentials: { service } as BridgeConnection['credentials']
  }
}

function movie(id: string): MediaRef {
  return { kind: 'movie', ids: { imdb: id }, title: `Movie ${id}`, year: 2024 }
}

interface FakeState {
  source: CanonicalBundle
  destination: CanonicalBundle
  destinationDuplicates?: Array<{
    scope: 'history' | 'progress' | 'library'
    aliases: string[]
    media: MediaRef
  }>
  verify?: CanonicalBundle
  write?: (bundle: CanonicalBundle, service: ServiceId) => ProviderWriteResult
  verifyScopes: SyncScopes[]
}

function fakeAdapter(id: ServiceId, state: FakeState): ProviderAdapter {
  return {
    id,
    capabilities: SERVICE_DEFINITIONS[id].capabilities,
    async snapshot({ connection }) {
      return {
        bundle: connection.slot === 'source' ? state.source : state.destination,
        issues: [],
        duplicates: connection.slot === 'destination'
          ? state.destinationDuplicates
          : undefined
      }
    },
    async resolveDestination() {
      return []
    },
    async write({ bundle }) {
      if (state.write) return state.write(bundle, id)
      const receipts: WriteReceipt[] = []
      for (const scope of ['history', 'progress', 'library'] as const) {
        bundle[scope].forEach((record, index) => receipts.push({
          id: `${id}:${scope}:${index}`,
          scope,
          status: 'confirmed',
          media: record.media
        }))
      }
      return {
        written: {
          history: bundle.history.length,
          progress: bundle.progress.length,
          library: bundle.library.length
        },
        issues: [],
        confirmedScopes: ['history', 'progress', 'library'],
        receipts
      }
    },
    async createCheckpoint() {
      return {}
    },
    async verify({ scopes }) {
      state.verifyScopes.push({ ...scopes })
      return { bundle: state.verify || state.destination, issues: [] }
    }
  }
}

function adapters(state: FakeState): Record<ServiceId, ProviderAdapter> {
  return Object.fromEntries(SERVICE_IDS.map(id => [id, fakeAdapter(id, state)])) as Record<
    ServiceId,
    ProviderAdapter
  >
}

function engineInput(source: ServiceId, destination: ServiceId): MediaBridgeEngineInput {
  return {
    source: connection(source, 'source'),
    destination: connection(destination, 'destination'),
    scopes: ALL_SCOPES
  }
}

test('previews all 36 directional routes through the provider registry', async () => {
  const state: FakeState = {
    source: createEmptyBundle(),
    destination: createEmptyBundle(),
    verifyScopes: []
  }
  const engine = createMediaBridgeEngine({
    adapters: adapters(state),
    resolveNuvioBundle: async bundle => bundle
  })
  for (const source of SERVICE_IDS) {
    for (const destination of SERVICE_IDS) {
      const prepared = await engine.preview(engineInput(source, destination))
      assert.equal(prepared.plan.stats.source, 0, `${source} -> ${destination}`)
    }
  }
})

test('is additive and leaves destination-only records out of the transfer', async () => {
  const source = createEmptyBundle()
  const destination = createEmptyBundle()
  source.library.push({
    media: movie('tt501'),
    addedAt: 100,
    lists: [{ service: 'trakt', kind: 'watchlist' }]
  })
  destination.library.push({
    media: movie('tt999'),
    addedAt: 100,
    lists: [{ service: 'simkl', kind: 'watchlist' }]
  })
  const state: FakeState = { source, destination, verifyScopes: [] }
  const engine = createMediaBridgeEngine({ adapters: adapters(state) })
  const prepared = await engine.preview(engineInput('trakt', 'simkl'))
  assert.equal(prepared.plan.transfer.library.length, 1)
  assert.equal(prepared.plan.transfer.library[0].media.ids.imdb, 'tt501')
  assert.ok(prepared.plan.rows.every(row => row.media.ids.imdb !== 'tt999'))
})

test('keeps a TMDB-only source identity while resolving a Nuvio-bound bundle', async () => {
  const source = createEmptyBundle()
  source.library.push({
    media: { kind: 'movie', ids: { tmdb: 118340 }, title: 'Guardians', year: 2014 },
    addedAt: 100,
    lists: [{ service: 'trakt', kind: 'watchlist' }]
  })
  const state: FakeState = {
    source,
    destination: createEmptyBundle(),
    verifyScopes: []
  }
  let resolutionCalls = 0
  let resolutionProfile: string | number | null | undefined
  const engine = createMediaBridgeEngine({
    adapters: adapters(state),
    async resolveNuvioBundle(bundle, _log, endpoint) {
      resolutionCalls++
      resolutionProfile = endpoint?.profileId
      return structuredClone(bundle)
    }
  })
  const prepared = await engine.preview(engineInput('trakt', 'nuvio'))
  assert.equal(resolutionCalls, 1)
  assert.equal(resolutionProfile, 2)
  assert.equal(prepared.plan.transfer.library[0].media.ids.imdb, undefined)
  assert.equal(prepared.plan.transfer.library[0].media.ids.tmdb, 118340)
})

test('retains Nuvio duplicate-alias evidence long enough to plan cleanup', async () => {
  const source = createEmptyBundle()
  const destination = createEmptyBundle()
  const media = movie('tt2015381')
  media.ids.tmdb = 118340
  const libraryRecord = {
    media,
    addedAt: 100,
    lists: [{ service: 'nuvio' as const, kind: 'library' as const }]
  }
  source.library.push({
    ...libraryRecord,
    lists: [{ service: 'trakt', kind: 'watchlist' }]
  })
  destination.library.push(libraryRecord)
  const state: FakeState = {
    source,
    destination,
    destinationDuplicates: [{
      scope: 'library',
      aliases: ['movie:imdb:tt2015381', 'movie:tmdb:118340'],
      media
    }],
    verifyScopes: []
  }
  const engine = createMediaBridgeEngine({
    adapters: adapters(state),
    resolveNuvioBundle: async bundle => bundle
  })
  const prepared = await engine.preview(engineInput('trakt', 'nuvio'))
  assert.equal(prepared.plan.stats.update, 1)
  assert.equal(prepared.plan.transfer.library.length, 1)
})

test('verifies only accepted scopes and promotes observed receipts to confirmed', async () => {
  const source = createEmptyBundle()
  const destination = createEmptyBundle()
  const verified = createEmptyBundle()
  source.history.push({ media: movie('tt601'), watchedAt: 100 })
  source.library.push({
    media: movie('tt602'),
    addedAt: 100,
    lists: [{ service: 'trakt', kind: 'watchlist' }]
  })
  verified.history.push({ media: movie('tt601'), watchedAt: 100 })

  const state: FakeState = {
    source,
    destination,
    verify: verified,
    verifyScopes: [],
    write(bundle, service) {
      return {
        written: { history: 1, progress: 0, library: 1 },
        issues: [],
        confirmedScopes: ['library'],
        receipts: [
          {
            id: `${service}:history:0`,
            scope: 'history',
            status: 'accepted',
            media: bundle.history[0].media
          },
          {
            id: `${service}:library:0`,
            scope: 'library',
            status: 'confirmed',
            media: bundle.library[0].media
          }
        ]
      }
    }
  }
  const events: string[] = []
  const engine = createMediaBridgeEngine({ adapters: adapters(state) })
  const result = await engine.run({
    ...engineInput('trakt', 'simkl'),
    onEvent: event => events.push(event.phase)
  })
  assert.deepEqual(state.verifyScopes, [{ history: true, progress: false, library: false }])
  assert.deepEqual(result.receipts.map(receipt => receipt.status), ['confirmed', 'confirmed'])
  assert.deepEqual(result.written, { history: 1, progress: 0, library: 1 })
  assert.ok(['validate', 'read', 'normalize', 'resolve', 'plan', 'write', 'verify', 'complete']
    .every(phase => events.includes(phase)))
})

test('marks an accepted record failed when selective verification cannot observe it', async () => {
  const source = createEmptyBundle()
  source.history.push({ media: movie('tt701'), watchedAt: 100 })
  const state: FakeState = {
    source,
    destination: createEmptyBundle(),
    verify: createEmptyBundle(),
    verifyScopes: [],
    write(bundle, service) {
      return {
        written: { history: 1, progress: 0, library: 0 },
        issues: [],
        receipts: [{
          id: `${service}:history:0`,
          scope: 'history',
          status: 'accepted',
          media: bundle.history[0].media
        }]
      }
    }
  }
  const engine = createMediaBridgeEngine({ adapters: adapters(state) })
  const result = await engine.run(engineInput('trakt', 'simkl'))
  assert.equal(result.receipts[0].status, 'failed')
  assert.equal(result.receipts[0].code, 'verification_unconfirmed')
  assert.equal(result.written.history, 0)
  assert.ok(result.issues.some(issue => issue.code === 'verification_unconfirmed'))
})

test('reports identity conflicts as non-skipping warnings with both records as evidence', async () => {
  const source = createEmptyBundle()
  source.history.push(
    {
      media: { kind: 'movie', ids: { imdb: 'tt801', tmdb: 801 }, title: 'Original', year: 2010 },
      watchedAt: 100
    },
    {
      media: { kind: 'movie', ids: { imdb: 'tt802', tmdb: 801 }, title: 'Remake', year: 2024 },
      watchedAt: 200
    }
  )
  const state: FakeState = {
    source,
    destination: createEmptyBundle(),
    verifyScopes: []
  }
  const engine = createMediaBridgeEngine({
    adapters: adapters(state),
    resolveNuvioBundle: async bundle => bundle
  })

  const prepared = await engine.preview(engineInput('trakt', 'simkl'))
  const warning = prepared.issues.find(issue => issue.code === 'identity_conflict')

  assert.equal(prepared.plan.stats.add, 2)
  assert.equal(prepared.plan.stats.skipped, 0)
  assert.equal(warning?.status, 'warning')
  assert.deepEqual(warning?.evidence?.sharedAliases, ['movie:tmdb:801'])
  assert.deepEqual(warning?.evidence?.conflictingNamespaces, ['imdb'])
  assert.ok(warning?.evidence?.candidates?.some(candidate => candidate.includes('Original (2010)')))
  assert.ok(warning?.evidence?.candidates?.some(candidate => candidate.includes('Remake (2024)')))
})

test('exposes stable mapping issue codes and keeps the portal activity UI wired to the engine', async () => {
  const source = createEmptyBundle()
  source.history.push({
    media: { kind: 'movie', ids: {}, title: 'Unknown' },
    watchedAt: 100
  })
  const state: FakeState = {
    source,
    destination: createEmptyBundle(),
    verifyScopes: []
  }
  const engine = createMediaBridgeEngine({ adapters: adapters(state) })
  const prepared = await engine.preview(engineInput('trakt', 'simkl'))
  assert.ok(prepared.issues.some(issue => issue.code === 'mapping_unresolved'))

  const component = await readFile(
    new URL('./MediaSyncBridge.vue', import.meta.url),
    'utf8'
  )
  assert.match(component, /<Teleport to="body">/)
  assert.match(component, /mediaBridgeEngine\.preview/)
  assert.match(component, /mediaBridgeEngine\.run/)
  assert.match(component, /activity\.value\.push/)
  assert.match(component, /previewIssueDetails/)
  assert.match(component, /formatIssueMedia\(issue\)/)
  assert.match(component, /previewRow\?\.diagnostics\.length/)
  assert.match(component, /issue\.itemLabel/)
  assert.doesNotMatch(component, /providerIssues\.slice\(/)
  assert.match(component, /const skippedIssueCount = computed/)
  assert.match(component, /const warningIssueCount = computed/)
  assert.match(component, /\{\{ skippedIssueCount \}\}.*\{\{ copy\.skipped \}\}/s)
  assert.match(component, /\{\{ warningIssueCount \}\}.*\{\{ copy\.warnings \}\}/s)
  assert.doesNotMatch(component, /\{\{ providerIssues\.length \}\}.*\{\{ copy\.skipped \}\}/s)
  assert.match(component, /async function copyActivityLogs\(\)/)
  assert.match(component, /navigator\.clipboard\?\.writeText/)
  assert.match(component, /copyActivityFallback/)
  assert.match(component, /activity-copy-button/)
})

test('strict Remapper mode rechecks mappings, skips unresolved records and only writes the reviewed destination', async t => {
  const source = createEmptyBundle()
  const media: MediaRef = {
    kind: 'series', ids: { trakt: 7, imdb: 'tt9' }, season: 2, episode: 3, videoId: 'trakt:81', title: 'Private show'
  }
  source.history.push({ media, watchedAt: 12345 })
  source.progress.push({ media, durationMs: 20000, positionMs: 1234, updatedAt: 9999 })
  source.library.push({ media: movie('tt11'), addedAt: 77, lists: [] })
  const state: FakeState = { source, destination: createEmptyBundle(), verifyScopes: [] }
  const registry = adapters(state)
  const writes: CanonicalBundle[] = []
  const write = registry.nuvio.write
  registry.nuvio.write = async options => {
    writes.push(options.bundle)
    return write(options)
  }
  registry.nuvio.resolveDestination = async () => assert.fail('no heuristic fallback')
  let revision = 12
  let statusRevision = 12
  let video = 'kitsu:30:12'
  let requests = 0
  t.mock.method(globalThis, 'fetch', async (_url: string, init: RequestInit) => {
    if (!init.body) return Response.json({ enabled: true, revision: statusRevision })
    requests++
    const { sources } = JSON.parse(String(init.body))
    return Response.json({
      revision,
      results: sources.map((ref: any) => ref.kind === 'movie'
        ? { status: 'ambiguous' }
        : { status: 'resolved', contentId: 'kitsu:30', videoId: video, expiry: null })
    })
  })
  const engine = createMediaBridgeEngine({
    adapters: registry,
    resolveNuvioBundle: async () => assert.fail('no title-based aliases'),
    async remapperCatalog() {
      return [
        { videoId: 'kitsu:30:12', season: 1, episode: 12 },
        { videoId: 'kitsu:30:13', season: 1, episode: 13 }
      ]
    }
  })
  const input = { ...engineInput('trakt', 'nuvio'), remapper: {} }
  await assert.rejects(engine.run(input), /Preview Remapper/)
  assert.equal(requests, 0)
  const preview = await engine.preview(input)
  assert.equal(preview.plan.stats.skipped, 1)
  assert.equal(preview.plan.stats.ambiguous, 1)
  assert.equal(preview.plan.stats.remapped, 2)
  assert.equal(preview.plan.transfer.library.length, 0)
  assert.equal(preview.plan.transfer.history[0].media.destinationContentId, 'kitsu:30')
  assert.equal(preview.plan.transfer.history[0].media.ids.imdb, undefined)
  assert.equal(preview.plan.transfer.progress[0].media.videoId, 'kitsu:30:12')
  assert.equal(preview.plan.transfer.progress[0].positionMs, 1234)
  assert.equal(preview.plan.transfer.history[0].watchedAt, 12345)
  assert.equal(preview.plan.transfer.progress[0].media.destinationEpisodeRemapped, true)
  const reviewed = { ...input, remapper: { reviewed: preview.remapper! } }
  revision = 13
  await assert.rejects(engine.run(reviewed), /changed/)
  revision = 12
  statusRevision = 13
  await assert.rejects(engine.run(reviewed), /changed/)
  statusRevision = 12
  video = 'kitsu:30:13'
  await assert.rejects(engine.run(reviewed), /changed/)
  video = 'kitsu:30:12'
  await assert.rejects(engine.run({ ...input, remapper: { reviewed: { ...preview.remapper!, expiry: 1 } } }), /expired/)
  assert.equal(writes.length, 0)
  const result = await engine.run(reviewed)
  assert.equal(writes.length, 1)
  assert.deepEqual(result.written, { history: 1, progress: 1, library: 0 })
  assert.equal(requests, 6)
})

test('verified movie matching never merges by title/year or exposes local server IDs', async t => {
  const source = createEmptyBundle()
  const destination = createEmptyBundle()
  const media: MediaRef = { kind: 'movie', title: 'Same title', year: 2020, ids: { plex: 'private', tmdb: 42 } }
  source.history.push({ media, watchedAt: 100 })
  destination.history.push({ media: { ...media, ids: { imdb: 'tt77', stremio: 'tt77' } }, watchedAt: 150 })
  const state: FakeState = { source, destination, verifyScopes: [] }
  const engine = createMediaBridgeEngine({ adapters: adapters(state) })
  t.mock.method(globalThis, 'fetch', async (_url: string, init: RequestInit) => {
    assert.deepEqual(JSON.parse(String(init.body)), {
      target: 'stremio', sources: [{ namespace: 'tmdb', kind: 'movie', id: '42' }]
    })
    return Response.json({ revision: 1, results: [{ status: 'resolved', contentId: 'tt11', videoId: 'tt11', expiry: null }] })
  })
  const input = { ...engineInput('plex', 'stremio'), remapper: {} }
  const preview = await engine.preview(input)
  assert.equal(preview.plan.stats.add, 1)
  assert.deepEqual(preview.plan.transfer.history[0].media.ids, { imdb: 'tt11', stremio: 'tt11' })
  destination.history[0].media.ids = { imdb: 'tt11', stremio: 'tt11' }
  assert.equal((await engine.preview(input)).plan.stats.alreadyPresent, 1)
  await assert.rejects(engine.preview({ ...engineInput('plex', 'trakt'), remapper: {} }), /Nuvio or Stremio/)
})
