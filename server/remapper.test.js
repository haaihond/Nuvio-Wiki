import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import express from 'express';
import { createRemapperHandler } from './remapper.js';

const key = 'synthetic-read-key-'.repeat(2);
const env = { REMAPPER_ENABLED: 'true', REMAPPER_URL: 'https://resolver.example.test/bridge/', REMAPPER_API_KEY: key };
const source = { namespace: 'trakt', id: '601', kind: 'episode', season: 2, episode: 3, order: 'aired' };
const input = { target: 'nuvio', sources: [source] };

async function endpoint(t, request, settings = env) {
  const app = express();
  app.use(express.json({ limit: '64kb' }));
  const handler = createRemapperHandler({ env: settings, request });
  app.route('/api/trakt/remapper').get(handler).post(handler);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const url = 'http://127.0.0.1:' + server.address().port + '/api/trakt/remapper';
  return async body => {
    const response = await fetch(url, {
      method: body ? 'POST' : 'GET',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer user-token', Cookie: 'sample=private' },
      ...(body && { body: JSON.stringify(body) })
    });
    assert.equal(response.headers.get('cache-control'), 'no-store');
    return { status: response.status, data: await response.json() };
  };
}

function answer(request) {
  return {
    ...request, graphRevision: 43, asOf: '2026-01-01T00:00:00.000Z', validUntil: null,
    status: 'resolved', safeToSync: true, truncated: false, diagnostics: [],
    candidates: [{
      trusted: true, complete: true, relation: 'equivalent', confidence: 1,
      evidence: [{ provenance: { url: 'https://private.example.test/' } }],
      parts: [{
        ref: { namespace: request.target.namespace, id: 'kitsu:123:14', kind: 'episode', episode: 14, order: 'native' },
        destination: { contentId: 'kitsu:123', videoId: 'kitsu:123:14', idFormat: 'kitsu' },
        coverage: { start: 0, end: 1 }
      }]
    }]
  };
}

test('disabled and malformed setups do not contact another service', async t => {
  let calls = 0;
  for (const settings of [
    {}, { ...env, REMAPPER_ENABLED: 'false' }, { ...env, REMAPPER_URL: 'not-an-origin' },
    { ...env, REMAPPER_URL: 'http://resolver.example.test' }, { ...env, REMAPPER_API_KEY: '' },
    { ...env, REMAPPER_URL: 'https://user:pass@example.test' },
    { ...env, REMAPPER_URL: 'https://example.test/?api_key=bad' }
  ]) {
    const send = await endpoint(t, () => { calls++; }, settings);
    assert.deepEqual(await send(), { status: 200, data: { enabled: false } });
    assert.equal((await send(input)).status, 503);
  }
  assert.equal(calls, 0);
});

test('accepts only typed, bounded public IDs, never caller URLs, media state or credentials', async t => {
  let calls = 0;
  const send = await endpoint(t, () => { calls++; });
  for (const body of [
    [], {}, { ...input, target: 'plex' }, { ...input, live: true }, { ...input, sources: [] },
    { ...input, sources: Array(51).fill(source) }, { ...input, url: 'http://localhost' },
    ...[
      null, { ...source, id: 12 }, { ...source, id: '12:3' }, { ...source, kind: 'movie' },
      { ...source, title: 'Private' }, { ...source, watchedAt: 123 }, { ...source, token: 'secret' },
      { ...source, episode: 0 }, { ...source, season: -1 }, { ...source, order: 'unknown' },
      { ...source, namespace: 'plex' }, { namespace: 'jellyfin', kind: 'movie', id: '1' },
      { namespace: 'simkl', id: '5', kind: 'show' }, { namespace: 'imdb', id: 'tt9', kind: 'episode' },
      { namespace: 'imdb', id: 'file:///library', kind: 'show' }
    ].map(ref => ({ target: 'nuvio', sources: [ref] }))
  ]) assert.equal((await send(body)).status, 400, JSON.stringify(body));
  assert.equal(calls, 0);
});

test('uses only fixed read routes, a server-owned key, stored evidence and sanitized outputs', async t => {
  const sent = [];
  const send = await endpoint(t, (url, options) => {
    sent.push({ url, options });
    if (options.method === 'GET') return Response.json({ database: { status: 'ready', graphRevision: 43 }, usage: {} });
    return Response.json({ results: JSON.parse(options.body).requests.map(answer) });
  });
  assert.deepEqual(await send(), { status: 200, data: { enabled: true, revision: 43 } });
  assert.deepEqual(await send(input), { status: 200, data: { revision: 43, results: [
    { status: 'resolved', contentId: 'kitsu:123', videoId: 'kitsu:123:14', expiry: null }
  ] } });
  assert.deepEqual(sent.map(r => r.url), ['https://resolver.example.test/bridge/v1/status', 'https://resolver.example.test/bridge/v1/resolve/batch']);
  for (const { options } of sent) {
    assert.equal(options.redirect, 'error');
    assert.deepEqual(options.headers, { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key });
  }
  assert.deepEqual(JSON.parse(sent[1].options.body), {
    requests: [{
      source, target: { namespace: 'nuvio', kind: 'episode', supportedIdFormats: ['imdb', 'kitsu'] },
      live: false, allowInferred: false
    }]
  });
});

test('supports movie, show, native episode, season zero and scoped SIMKL identities', async t => {
  const sources = [
    { namespace: 'imdb', kind: 'movie', id: 'tt11' },
    { namespace: 'simkl', kind: 'show', catalog: 'tv', id: '12' },
    { namespace: 'trakt', id: '42', kind: 'episode' },
    { namespace: 'imdb', id: 'tt11', kind: 'episode', order: 'aired', season: 0, episode: 3 },
    { namespace: 'simkl', id: '5', kind: 'episode', catalog: 'anime', order: 'native', episode: 14, episodeType: 'R' }
  ];
  const send = await endpoint(t, (_url, options) => {
    const { requests } = JSON.parse(options.body);
    const results = requests.map(answer);
    for (const index of [0, 1, 3]) {
      const kind = sources[index].kind;
      const videoId = kind === 'episode' ? 'tt11:0:3' : kind === 'movie' ? 'tt11' : undefined;
      const part = results[index].candidates[0].parts[0];
      part.ref = { namespace: 'stremio', id: videoId || 'tt11', kind,
        ...(kind === 'episode' && { episode: 3, season: 0, order: 'aired' }) };
      part.destination = { idFormat: 'imdb', contentId: 'tt11', videoId };
    }
    return Response.json({ results });
  }, { REMAPPER_ENABLED: 'true', REMAPPER_URL: 'http://127.0.0.1:3000' });
  const result = await send({ target: 'stremio', sources });
  assert.equal(result.status, 200);
  assert.deepEqual(result.data.results.map(r => r.videoId), ['tt11', undefined, 'kitsu:123:14', 'tt11:0:3', 'kitsu:123:14']);
  assert.ok(result.data.results.every(r => r.status === 'resolved'));
});

test('incomplete, untrusted, conflicting and stale answers never release IDs to the browser', async t => {
  const variants = [
    row => { row.status = 'ambiguous'; },
    row => { row.status = 'partial'; },
    row => { row.status = 'not_found'; },
    row => { row.status = 'unavailable'; },
    row => { row.safeToSync = false; },
    row => { row.truncated = true; },
    row => { row.diagnostics = [{ code: 'explicit_exclusion' }]; },
    row => { row.candidates[0].trusted = false; },
    row => { row.candidates[0].complete = false; },
    row => { row.candidates[0].parts[0].coverage.end = 0.5; },
    row => { row.candidates.push(row.candidates[0]); },
    row => { row.candidates[0].parts.push(row.candidates[0].parts[0]); },
    row => { row.candidates[0].parts[0].ref.order = 'dvd'; },
    row => { row.candidates[0].parts[0].destination.videoId = 'kitsu:123:15'; },
    row => { row.candidates[0].parts[0].destination.contentId = 'https://private.example.test'; },
    row => { row.candidates[0].parts[0].destination = null; },
    row => { row.asOf = 2026; },
    row => { row.validUntil = [2099]; },
    row => { row.validUntil = '2000-01-01T00:00:00Z'; }
  ];
  const send = await endpoint(t, (_url, { body }) => {
    const results = JSON.parse(body).requests.map(answer);
    variants.forEach((mutate, index) => mutate(results[index]));
    return Response.json({ results });
  });
  const result = await send({ ...input, sources: variants.map(() => source) });
  assert.equal(result.status, 200);
  for (const row of result.data.results) {
    assert.deepEqual(Object.keys(row), ['status']);
    assert.notEqual(row.status, 'resolved');
  }
  assert.equal(result.data.results.at(-1).status, 'expired');
  assert.equal(result.data.results[2].status, 'unsafe');
  assert.equal(result.data.results[11].status, 'multipart');
});

test('preserves rate-limit signals but not private upstream error details', async t => {
  const send = await endpoint(t, () => Response.json({ reason: 'sensitive' }, {
    status: 429, headers: { 'Retry-After': '8' }
  }));
  assert.deepEqual(await send(input), { status: 429, data: { error: 'Remapper is busy.' } });
});

test('rejects short, reordered, mixed revision, oversized and failed responses without leaking their content', async t => {
  const second = { ...source, episode: 7 };
  let variant;
  const send = await endpoint(t, (_url, { body }) => {
    const results = JSON.parse(body).requests.map(answer);
    return variant(results);
  });
  for (variant of [
    results => Response.json({ results: results.slice(0, 1) }),
    results => Response.json({ results: results.reverse() }),
    results => { results[1].graphRevision++; return Response.json({ results }); },
    results => { results[1].target.namespace = 'stremio'; return Response.json({ results }); },
    () => Response.json({ secret: key }, { status: 401 }),
    () => Response.json({ secret: 'a'.repeat(4194304) }),
    () => { throw new Error('Loopback ' + key); }
  ]) {
    assert.deepEqual(await send({ ...input, sources: [source, second] }), {
      status: 502, data: { error: 'Remapper unavailable. Try again later.' }
    });
  }
});
