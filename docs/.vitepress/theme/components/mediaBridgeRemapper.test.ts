import assert from 'node:assert/strict'
import test from 'node:test'
import { createEmptyBundle, type MediaRef } from './mediaBridgeCore.ts'
import { pushMediaBridge, type BridgeConnection } from './mediaBridgeProviders.ts'
import { refreshRemapperCatalogs } from './media-bridge/legacy-providers.ts'
import { readStremioWatchedVideoIds } from './stremioWatched.ts'
import { remapperReferences, remapperStatus, resolveRemapper } from './media-bridge/remapper.ts'

const episode: MediaRef = {
  kind: 'series', ids: { trakt: 73, imdb: 'tt221', plex: 'private-local-id' },
  title: 'Private show title', season: 2, episode: 3, videoId: 'trakt:488'
}
const destination = { service: 'nuvio', accountId: 'private-account' } as BridgeConnection
const scopes = { history: true, progress: true, library: true }
const resolved = { status: 'resolved', contentId: 'kitsu:987', videoId: 'kitsu:987:14', expiry: null }

test('keeps entity and parent references separate; never assumes private-server episode order', () => {
  assert.deepEqual(remapperReferences('trakt', 'history', episode), [
    { namespace: 'trakt', id: '488', kind: 'episode' },
    { namespace: 'trakt', id: '73', kind: 'episode', season: 2, episode: 3, order: 'aired' }
  ])
  for (const service of ['plex', 'jellyfin', 'nuvio'] as const) {
    assert.deepEqual(remapperReferences(service, 'history', episode), [])
  }
  assert.deepEqual(remapperReferences('plex', 'library', { ...episode, kind: 'movie' }), [
    { namespace: 'imdb', id: 'tt221', kind: 'movie' }
  ])
  assert.deepEqual(remapperReferences('jellyfin', 'library', {
    kind: 'movie', ids: { jellyfin: 'local-key', tmdb: 99999999999999999 }
  }), [])
  assert.deepEqual(remapperReferences('trakt', 'progress', { kind: 'series', ids: { trakt: 99 } }), [])
})

test('retains the native SIMKL catalog and numbering rather than projected TVDB coordinates', () => {
  assert.deepEqual(remapperReferences('simkl', 'history', {
    ...episode, ids: { simkl: '9007199254740993', tvdb: '20' }, simklSource: { catalog: 'anime', episode: 15 }
  }), [{
    namespace: 'simkl', id: '9007199254740993', kind: 'episode', order: 'native',
    catalog: 'anime', episode: 15, episodeType: 'R'
  }])
  assert.deepEqual(remapperReferences('simkl', 'history', {
    ...episode, ids: { simkl: 5 }, simklSource: { catalog: 'tv', season: 0, episode: 1 }
  }), [{ namespace: 'simkl', id: '5', kind: 'episode', order: 'aired', catalog: 'tv', season: 0, episode: 1 }])
  assert.deepEqual(remapperReferences('simkl', 'history', { ...episode, ids: { simkl: 5 } }), [])
  assert.deepEqual(remapperReferences('simkl', 'library', {
    kind: 'movie', ids: { simkl: 67, imdb: 'tt22' }, simklSource: { catalog: 'anime' }
  }), [{ namespace: 'simkl', id: '67', kind: 'movie', catalog: 'anime' }])
})

test('accepts known Kitsu video owners, explicit Cinemeta season zero and no opaque addon IDs', () => {
  const kitsu: MediaRef = { ...episode, ids: { stremio: 'kitsu:123' }, videoId: 'kitsu:123:14', season: 1, episode: 14 }
  for (const service of ['nuvio', 'stremio'] as const) {
    assert.deepEqual(remapperReferences(service, 'history', kitsu), [
      { namespace: 'kitsu', id: '123', kind: 'episode', episode: 14, order: 'native' }
    ])
    assert.deepEqual(remapperReferences(service, 'history', { ...kitsu, videoId: 'kitsu:456:14' }), [])
    assert.deepEqual(remapperReferences(service, 'history', { ...kitsu, episode: 3 }), [])
    assert.deepEqual(remapperReferences(service, 'history', { ...kitsu, season: 2 }), [])
    assert.deepEqual(remapperReferences(service, 'history', { ...kitsu, videoId: 'addon:private' }), [])
  }
  const special = { ...episode, ids: { imdb: 'tt39', stremio: 'tt39' }, season: 0, videoId: 'tt39:0:3' }
  assert.deepEqual(remapperReferences('stremio', 'history', special), [
    { namespace: 'imdb', id: 'tt39', kind: 'episode', order: 'aired', season: 0, episode: 3 }
  ])
  assert.deepEqual(remapperReferences('stremio', 'history', { ...special, episode: 4 }), [])
})

test('only sends selected public references once, batches by 50 and uses one catalog per owner', async t => {
  const source = createEmptyBundle()
  for (let i = 1; i <= 53; i++) {
    const media = { ...episode, episode: i, videoId: 'trakt:' + (100 + i) }
    source.history.push({ media, watchedAt: 123, eventId: 'private-event' })
    source.progress.push({ media, updatedAt: 456, percentage: 50 })
  }
  source.library.push({ media: { kind: 'movie', ids: { imdb: 'tt999' } }, addedAt: 3, lists: [] })
  const counts: number[] = []
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    assert.equal(url, '/api/trakt/remapper')
    assert.equal(init.credentials, 'omit')
    assert.equal(init.mode, 'same-origin')
    assert.equal(init.redirect, 'error')
    assert.equal(init.referrerPolicy, 'no-referrer')
    assert.doesNotMatch(String(init.body), /private|progress|token|watched|title|tt999|percentage|account/i)
    const { target, sources } = JSON.parse(String(init.body))
    assert.equal(target, 'nuvio')
    counts.push(sources.length)
    return Response.json({ revision: 15, results: sources.map((r: any) => ({
      ...resolved, videoId: 'kitsu:987:' + (r.episode || Number(r.id) - 100)
    })) })
  })
  let catalogCalls = 0
  const checked = await resolveRemapper({
    source, service: 'trakt', destination, scopes: { ...scopes, library: false }, log: () => {},
    async catalog(_connection, contentId) {
      catalogCalls++
      assert.equal(contentId, 'kitsu:987')
      return [{ videoId: 'kitsu:987:1', season: 3, episode: 6 }]
    }
  })
  assert.deepEqual(counts, [50, 50, 6])
  assert.equal(catalogCalls, 1)
  const match = checked.match(source.history[0].media, 'history')
  assert.equal(match.status, 'mapped')
  assert.equal(match.media.videoId, 'kitsu:987:1')
  assert.equal(match.media.season, 3)
  assert.equal(match.media.episode, 6)
  assert.deepEqual(match.media.ids, { stremio: 'kitsu:987', external: { kitsu: 987 } })
  assert.equal(checked.match(source.history[1].media, 'progress').status, 'unresolved')
  assert.equal(source.history[0].media.videoId, 'trakt:101')
})

test('rejects competing proofs, unsafe matches and duplicate destination videos without a fallback', async t => {
  const source = createEmptyBundle()
  source.history.push({ media: episode, watchedAt: 100 })
  let results: unknown[]
  let catalogCalls = 0
  t.mock.method(globalThis, 'fetch', async () => Response.json({ revision: 4, results }))
  const options = {
    source, service: 'trakt' as const, destination, scopes, log: () => {},
    async catalog() {
      catalogCalls++
      return [{ videoId: resolved.videoId, season: 1, episode: 14 }]
    }
  }
  for (const status of ['partial', 'unsafe', 'unavailable', 'expired', 'multipart', 'ambiguous']) {
    results = [resolved, { status }]
    const check = await resolveRemapper(options)
    assert.equal(check.match(episode, 'history').status, status === 'ambiguous' ? 'ambiguous' : 'unresolved')
  }
  results = [resolved, { ...resolved, videoId: 'kitsu:987:15' }]
  assert.equal((await resolveRemapper(options)).match(episode, 'history').status, 'ambiguous')
  assert.equal(catalogCalls, 0)
  results = [{ status: 'not_found' }, resolved]
  assert.equal((await resolveRemapper(options)).match(episode, 'history').status, 'mapped')
  const duplicate = await resolveRemapper({ ...options, async catalog() {
    return [...await options.catalog(), ...await options.catalog()]
  } })
  assert.equal(duplicate.match(episode, 'history').status, 'unresolved')
  const conflicting = await resolveRemapper({ ...options, async catalog() {
    return [...await options.catalog(), { videoId: 'kitsu:987:alternate', season: 1, episode: 14 }]
  } })
  assert.equal(conflicting.match(episode, 'history').status, 'unresolved')
  results = [{ ...resolved, expiry: 1 }, resolved]
  assert.equal((await resolveRemapper(options)).match(episode, 'history').status, 'unresolved')
  results = [resolved]
  await assert.rejects(resolveRemapper(options), /unavailable/)
  results = [resolved, { ...resolved, videoId: 'opaque:1' }]
  await assert.rejects(resolveRemapper(options), /unavailable/)
})

test('rejects a graph change across pages, failed service checks and private upstream error details', async t => {
  const source = createEmptyBundle()
  for (let i = 0; i < 51; i++) {
    source.history.push({ media: { kind: 'movie', ids: { imdb: 'tt' + i } }, watchedAt: 10 })
  }
  let revision = 0
  const mocked = t.mock.method(globalThis, 'fetch', async (_url: string, init: RequestInit) => {
    const sources = JSON.parse(String(init.body)).sources
    return Response.json({ revision: ++revision, results: sources.map(() => ({ status: 'not_found' })) })
  })
  await assert.rejects(resolveRemapper({ source, service: 'plex', destination, scopes, log: () => {} }), /changed/)
  mocked.mock.mockImplementation(async () => Response.json({ enabled: false }))
  assert.equal(await remapperStatus(), null)
  mocked.mock.mockImplementation(async () => Response.json({ error: 'private details' }, { status: 500 }))
  await assert.rejects(remapperStatus(), error => {
    assert.doesNotMatch(String(error), /private details/)
    assert.match(String(error), /unavailable/)
    return true
  })
})

test('writes verified Kitsu history and progress against the installed Stremio catalog, never a lookalike', async t => {
  const connection: BridgeConnection = {
    service: 'stremio', slot: 'destination', accountId: 'synthetic', displayName: 'Demo',
    credentials: { service: 'stremio', authKey: 'fixture' }
  }
  const source = createEmptyBundle()
  source.history.push({ media: episode, watchedAt: 12345 })
  const later = { ...episode, episode: 4, videoId: 'trakt:489' }
  source.progress.push({ media: later, updatedAt: 12346, durationMs: 120000, positionMs: 60000 })
  const ids = ['kitsu:987:14', 'kitsu:987:15']
  let owner = 'kitsu:987'
  let writes: any[] = []
  const unexpected: string[] = []
  t.mock.method(globalThis, 'fetch', async (input, init) => {
    const url = new URL(String(input), 'https://wiki.example.test')
    const body = JSON.parse(String(init?.body || '{}'))
    if (url.pathname === '/api/trakt/remapper') {
      assert.equal(body.target, 'stremio')
      return Response.json({ revision: 1, results: body.sources.map((ref: any) => ({
        ...resolved, videoId: ids[ref.episode === 4 || ref.id === '489' ? 1 : 0]
      })) })
    }
    if (url.pathname === '/api/datastoreGet') return Response.json({ result: [] })
    if (url.pathname === '/api/addonCollectionGet') return Response.json({ result: { addons: [{
      transportUrl: 'https://catalog.example.test/manifest.json',
      manifest: { id: 'test.kitsu', resources: ['meta'], types: ['anime'], idPrefixes: ['kitsu'] }
    }] } })
    if (url.hostname === 'catalog.example.test' && decodeURIComponent(url.pathname) === '/meta/anime/kitsu:987.json') {
      return Response.json({ meta: { id: owner, videos: ids.map((id, i) => ({ id, season: 1, episode: 14 + i })) } })
    }
    if (url.pathname === '/api/datastorePut') {
      writes = body.changes
      return Response.json({ result: { success: true } })
    }
    unexpected.push(url.pathname)
    return Response.json({}, { status: 404 })
  })
  const options = { source, service: 'trakt' as const, destination: connection, scopes, log: () => {} }
  const check = await resolveRemapper(options)
  const history = check.match(episode, 'history')
  const progress = check.match(later, 'progress')
  assert.equal(history.status, 'mapped')
  assert.equal(progress.status, 'mapped')
  const bundle = createEmptyBundle()
  bundle.history.push({ ...source.history[0], media: history.media })
  bundle.progress.push({ ...source.progress[0], media: progress.media })
  await pushMediaBridge({ connection, bundle, scopes })
  assert.equal(writes.length, 1)
  assert.equal(writes[0]._id, owner)
  assert.equal(writes[0].state.video_id, ids[1])
  assert.deepEqual(await readStremioWatchedVideoIds(writes[0].state.watched, ids), [ids[0]])
  owner = 'kitsu:999'
  refreshRemapperCatalogs(connection)
  const stale = await resolveRemapper(options)
  assert.equal(stale.match(episode, 'history').status, 'unresolved')
  assert.deepEqual(unexpected, [])
})
