import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fork, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { generateAdminSecret } from './admin.js';

const origin = 'http://localhost:5173';
const offline = new URL('./fixtures/admin-offline.mjs', import.meta.url).href;
const changes = {
  TRAKT_CLIENT_SECRET: 'private-trakt',
  SIMKL_CLIENT_ID: 'public-simkl',
  SIMKL_CLIENT_SECRET: 'private-simkl',
  GEMINI_API_KEY: 'private-gemini',
  TMDB_API_KEY: 'private-tmdb',
  TURNSTILE_SITE_KEY: 'public-challenge',
  TURNSTILE_SECRET_KEY: 'private-challenge',
  PENGUPLAY_CREATION_KEY: 'private-creation',
  REMAPPER_API_KEY: 'private-read-'.repeat(3)
};

function assertNoSecrets(text) {
  assert.doesNotMatch(text, /private-(trakt|simkl|gemini|tmdb|challenge|creation|read-|rotation|rejected)|nuvio-admin:/);
}

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'admin-routes-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const env = {
    ADMIN_DASHBOARD_SECRET: generateAdminSecret(), ALLOWED_ORIGIN: origin,
    REMAPPER_URL: 'https://resolver.example.test', REMAPPER_ENABLED: 'true',
    ADMIN_DATA_DB_FILE: join(dir, 'admin.sqlite'),
    METADATA_CACHE_DB_FILE: join(dir, 'metadata.sqlite'),
    PROFILE_SHARE_DB_FILE: join(dir, 'profiles.sqlite'),
    FILE_SEARCH_DATA_FILE: join(dir, 'files.json'), CACHE_DATA_FILE: join(dir, 'cache.json'),
    KNOWLEDGE_MODE: 'cache'
  };
  const dotEnv = join(dir, '.env');
  const contents = 'TRAKT_CLIENT_ID=public-trakt\nTMDB_API_KEY=\n';
  writeFileSync(dotEnv, contents);

  async function run(overrides = {}) {
    const child = fork(join(import.meta.dirname, 'index.js'), {
      cwd: dir, env: { ...env, ...overrides }, execArgv: ['--import', offline], silent: true
    });
    let logs = '';
    child.stdout.on('data', chunk => { logs += chunk; });
    child.stderr.on('data', chunk => { logs += chunk; });
    const close = once(child, 'close');
    const stop = async () => {
      if (!child.killed) child.kill();
      await close;
      assertNoSecrets(logs);
      assert.equal(readFileSync(dotEnv, 'utf8'), contents);
    };
    const [{ port }] = await Promise.race([
      once(child, 'message'),
      close.then(() => { throw new Error('Test server stopped before listening.'); })
    ]);

    let cookie = '';
    async function request(path, status, body, extraHeaders = {}, method = body === undefined ? 'GET' : 'POST') {
      const headers = { origin, 'content-type': 'application/json', cookie, ...extraHeaders };
      if (!headers.origin) delete headers.origin;
      const response = await fetch('http://127.0.0.1:' + port + '/api/' + path, {
        method, headers, body: typeof body === 'string' ? body : JSON.stringify(body)
      });
      const text = await response.text();
      assertNoSecrets(text);
      assert.equal(response.status, status, path + ': ' + text.slice(0, 150));
      if (path.startsWith('admin/')) assert.match(response.headers.get('cache-control'), /no-store/);
      if (response.status === 201) cookie = response.headers.get('set-cookie').split(';')[0];
      return response.headers.get('content-type')?.includes('application/json') ? JSON.parse(text) : text;
    }
    const unlock = () => request('admin/session', 201, { secret: env.ADMIN_DASHBOARD_SECRET });
    return { request, unlock, stop };
  }

  function refresh(script, expected) {
    const result = spawnSync(process.execPath, ['--import', offline, join(import.meta.dirname, script)], {
      cwd: dir, env, encoding: 'utf8', timeout: 15_000
    });
    assertNoSecrets(result.stdout + result.stderr);
    assert.equal(result.status, expected);
    return result.stdout;
  }
  return { run, refresh };
}

test('Express protects writes, handles malformed secrets privately, and enforces env precedence', async t => {
  const { run } = fixture(t);
  const { request, unlock, stop } = await run();
  try {
    await request('admin/credentials', 404);
    await request('admin/credentials', 404, { changes });
    assert.equal((await request('ai/health', 200)).configured, false);
    await request('ai/chat', 503, { messages: [{ role: 'user', content: 'Question' }] });
    const session = await unlock();

    const initial = await request('admin/credentials', 200);
    const overview = await request('admin/overview', 200);
    assert.deepEqual(initial, overview.credentials);
    assert.equal(overview.security.currentSessionExpiresAt, session.idleExpiresAt);
    assert.equal(initial.fields.TRAKT_CLIENT_ID, 'environment');
    assert.equal(initial.fields.TMDB_API_KEY, 'missing');
    const payload = { revision: initial.revision, changes };
    await request('admin/credentials', 404, payload, { origin: '' });
    await request('admin/credentials', 404, payload, { origin: 'https://unrelated.example' });
    await request('admin/credentials', 404, payload, { 'sec-fetch-site': 'cross-site' });
    await request('admin/credentials', 400, payload, { 'content-type': 'text/plain' });
    await request('admin/credentials', 400, '{"private-creation"');
    await request('admin/credentials', 413, { data: 'private-creation'.repeat(300) });
    await request('admin/credentials', 400, { ...payload, changes: { ...changes, PORT: '42' } });
    await request('admin/credentials', 409, { ...payload, changes: { ...changes, TRAKT_CLIENT_ID: null } });
    assert.deepEqual(await request('admin/credentials', 200), initial);
    const saved = await request('admin/credentials', 200, payload);
    assert.equal(saved.fields.TMDB_API_KEY, 'stored');
    assert.notEqual(saved.revision, initial.revision);
    await request('admin/credentials', 409, payload);
    await request('admin/session', 204, undefined, {}, 'DELETE');
    await request('admin/credentials', 404, { revision: saved.revision, changes });
  } finally { await stop(); }

  const restarted = await run({ TMDB_API_KEY: 'private-rotation' });
  try {
    await restarted.unlock();
    const settings = await restarted.request('admin/credentials', 200);
    assert.equal(settings.fields.TMDB_API_KEY, 'environment');
    assert.equal(settings.fields.GEMINI_API_KEY, 'stored');
    await restarted.request('admin/credentials', 409, {
      revision: settings.revision, changes: { TMDB_API_KEY: null }
    });
  } finally { await restarted.stop(); }
});

test('both refresh jobs and all six provider paths consume local settings without a restart', async t => {
  const { run, refresh } = fixture(t);
  const { request, unlock, stop } = await run();
  try {
    await unlock();
    const initial = await request('admin/credentials', 200);
    assert.equal((await request('trakt/remapper', 200)).enabled, false);
    assert.equal((await request('trakt/tmdb-config', 200)).hasKey, false);
    const saved = await request('admin/credentials', 200, { revision: initial.revision, changes });
    const overview = await request('admin/overview', 200);
    assert.deepEqual(overview.integrations, {
      gemini: true, tmdb: true, trakt: true, simkl: true, penguplay: true, remapper: true, adminDashboard: true
    });
    assert.equal((await request('trakt/remapper', 200)).revision, 7);
    assert.equal((await request('trakt/tmdb-config', 200)).hasKey, true);
    const metadata = await request('trakt/enrich-metadata', 200, {
      items: [{ content_id: 'sample', content_type: 'movie', _ids: { tmdb: 11 } }]
    });
    assert.equal(metadata.results[0].description, 'Synthetic plot');
    assert.equal((await request('penguplay/turnstile-config', 200)).siteKey, 'public-challenge');
    assert.ok((await request('penguplay/create', 200, { turnstileToken: 'demo' })).receipt);
    for (const provider of ['trakt', 'simkl']) {
      const login = () => request(provider + '/login-url', 200, {});
      const { state, client_id } = await login();
      assert.equal(client_id, 'public-' + provider);
      const callback = provider + '/callback?state=';
      const page = await request(callback + state + '&code=accept', 200);
      assert.ok(page.includes(provider + '-issued'));
      await request(callback + (await login()).state + '&code=reject', 502);
    }
    assert.deepEqual(await request('trakt/refresh', 200, { refresh_token: 'refresh' }), {
      access_token: 'trakt-issued'
    });
    const chat = () => request('ai/chat', 200, { messages: [{ role: 'user', content: 'Hello' }] });
    assert.match(await chat(), /Connected/);
    assert.equal((await request('ai/health', 200)).knowledgeLoaded, true);
    refresh('refresh-cache.js', 0);
    assert.match(refresh('refresh-file-search.js', 0), /File Search store ready/);
    assert.equal((await request('admin/overview', 200)).knowledge.fileSearch.loaded, true);
    const rotated = await request('admin/credentials', 200, {
      revision: saved.revision, changes: { GEMINI_API_KEY: 'private-rotation' }
    });
    assert.equal((await request('ai/health', 200)).knowledgeLoaded, false);
    assert.equal((await request('admin/overview', 200)).knowledge.fileSearch.loaded, false);
    assert.match(await chat(), /Rotated/);
    const rejected = await request('admin/credentials', 200, {
      revision: rotated.revision, changes: { GEMINI_API_KEY: 'private-rejected' }
    });
    assert.match(await chat(), /temporarily unavailable/);
    refresh('refresh-file-search.js', 1);
    await request('admin/credentials', 200, {
      revision: rejected.revision,
      changes: Object.fromEntries(Object.keys(changes).map(name => [name, null]))
    });
    assert.equal((await request('ai/health', 200)).configured, false);
    assert.equal((await request('trakt/remapper', 200)).enabled, false);
    assert.equal((await request('trakt/tmdb-config', 200)).hasKey, false);
    await request('penguplay/turnstile-config', 503);
    await request('admin/overview', 200);
  } finally { await stop(); }
});

test('credential changes are rate-limited independently of ordinary dashboard reads', async t => {
  const { run } = fixture(t);
  const { request, unlock, stop } = await run();
  try {
    await unlock();
    const before = await request('admin/credentials', 200);
    for (let i = 0; i < 30; i++) await request('admin/credentials', 400, {});
    await request('admin/credentials', 429, { revision: before.revision, changes });
    assert.deepEqual((await request('admin/overview', 200)).credentials, before);
  } finally { await stop(); }
});
