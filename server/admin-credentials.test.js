import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { generateAdminSecret } from './admin.js';
import { createAdminDataStore } from './admin-data.js';
import { createIntegrationCredentials, readGeminiCredential } from './admin-credentials.js';

function setup(t, overrides = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'nuvio-credentials-'));
  const env = {
    ADMIN_DASHBOARD_SECRET: generateAdminSecret(),
    ADMIN_DATA_DB_FILE: join(dir, 'admin-data.sqlite'),
    ...overrides
  };
  const handles = new Set();
  t.after(() => {
    for (const handle of handles) handle.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const connect = (changes = {}) => {
    const persistence = createAdminDataStore({ file: env.ADMIN_DATA_DB_FILE });
    handles.add(persistence);
    return {
      persistence,
      store: createIntegrationCredentials({ persistence, env: { ...env, ...changes } })
    };
  };
  return { dir, env, connect, ...connect() };
}

function save(store, changes) {
  return store.update({ revision: store.snapshot().revision, changes });
}

test('encrypted overlays survive restart and never overwrite environment settings', t => {
  const { dir, env, connect, store, persistence } = setup(t, { TRAKT_CLIENT_ID: 'env-trakt-client' });
  const settings = { GEMINI_API_KEY: 'synthetic-local-gemini', TRAKT_CLIENT_SECRET: 'synthetic-trakt-secret' };
  const saved = save(store, settings);
  assert.equal(saved.issue, null);
  assert.equal(saved.wrapping, 'admin-secret');
  assert.equal(saved.fields.TRAKT_CLIENT_ID, 'environment');
  assert.equal(saved.fields.TRAKT_CLIENT_SECRET, 'stored');
  assert.equal(saved.fields.TMDB_API_KEY, 'missing');

  for (const value of [...Object.values(settings), env.TRAKT_CLIENT_ID, env.ADMIN_DASHBOARD_SECRET]) {
    assert.ok(!JSON.stringify(saved).includes(value));
    assert.ok(!persistence.loadCredentialEnvelope().includes(value));
    for (const file of readdirSync(dir)) assert.ok(!readFileSync(join(dir, file)).includes(value));
  }

  const generation = store.gemini().credentialId;
  assert.ok(generation);
  assert.deepEqual(readGeminiCredential(env), store.gemini());
  const reopened = connect().store;
  assert.equal(reopened.get('TRAKT_CLIENT_SECRET'), settings.TRAKT_CLIENT_SECRET);
  assert.equal(reopened.gemini().apiKey, settings.GEMINI_API_KEY);
  assert.equal(reopened.gemini().credentialId, generation);
  save(reopened, { TRAKT_CLIENT_SECRET: 'replacement-oauth-secret' });
  assert.equal(reopened.gemini().credentialId, generation);
  save(reopened, { GEMINI_API_KEY: 'replacement-gemini-key' });
  assert.notEqual(reopened.gemini().credentialId, generation);

  const override = connect({ GEMINI_API_KEY: 'from-environment' }).store;
  assert.equal(override.gemini().apiKey, 'from-environment');
  assert.equal(override.gemini().credentialId, null);
  assert.equal(override.snapshot().fields.GEMINI_API_KEY, 'environment');
  for (const value of [null, 'new']) {
    assert.throws(() => save(override, { TMDB_API_KEY: 'first', GEMINI_API_KEY: value }), { status: 409 });
  }
  assert.equal(override.snapshot().fields.TMDB_API_KEY, 'missing');
  assert.equal(connect().store.gemini().apiKey, 'replacement-gemini-key');
  save(reopened, { TRAKT_CLIENT_SECRET: null, GEMINI_API_KEY: null });
  assert.equal(persistence.loadCredentialEnvelope(), null);
  assert.equal(connect().store.gemini().apiKey, '');
});

test('one invalid or unlisted field rejects the entire change without reflecting input', t => {
  const { store, persistence } = setup(t);
  const initial = store.snapshot();
  const bad = [
    null, [], {}, '', { ADMIN_DASHBOARD_SECRET: 'fake' }, { ALLOWED_ORIGIN: 'other' },
    { ADMIN_CREDENTIALS_KEY: 'fake' }, { REMAPPER_URL: 'other' }, { REMAPPER_API_KEY: 'short' },
    { TRAKT_CLIENT_ID: 'untrusted<value>' }, { SIMKL_CLIENT_ID: 'client&other' },
    { GEMINI_API_KEY: 'bad\nvalue' }, { TMDB_API_KEY: ' ' }, { TURNSTILE_SECRET_KEY: '' },
    { TURNSTILE_SITE_KEY: 'not safe' }, { TRAKT_CLIENT_SECRET: false },
    { TMDB_API_KEY: 'x'.repeat(513) }, { PENGUPLAY_CREATION_KEY: null },
    JSON.parse('{"__proto__":"not-an-option"}'), { constructor: 'not-an-option' }
  ];
  for (const changes of bad) assert.throws(() => save(store, changes), { status: 400 });
  assert.throws(() => save(store, { TMDB_API_KEY: 'not-applied', PORT: '42' }), { status: 400 });
  assert.deepEqual(store.snapshot(), initial);
  assert.equal(persistence.loadCredentialEnvelope(), null);
  assert.throws(() => store.get('ADMIN_DASHBOARD_SECRET'));
});

test('stale tabs, competing writers, and disk errors cannot silently lose credentials', t => {
  const { store, connect, env, persistence } = setup(t);
  const other = connect().store;
  const previous = store.snapshot().revision;
  save(store, { TMDB_API_KEY: 'committed-key' });
  assert.throws(() => store.update({ revision: previous, changes: { TMDB_API_KEY: null } }), { status: 409 });
  assert.throws(() => save(other, { TMDB_API_KEY: 'not-committed' }), { status: 409 });
  assert.equal(other.get('TMDB_API_KEY'), 'committed-key');
  const faulty = createIntegrationCredentials({ env, persistence: {
    ...persistence,
    saveCredentialEnvelope() { throw new Error('test disk error containing a synthetic private value'); }
  } });
  assert.throws(() => save(faulty, { TMDB_API_KEY: 'not-committed' }), error =>
    error.status === 503 && !error.message.includes('private value'));
  assert.equal(faulty.get('TMDB_API_KEY'), 'committed-key');
  assert.equal(connect().store.get('TMDB_API_KEY'), 'committed-key');
});

test('failed decryption and weak setup never overwrite stored data or disable environment keys', t => {
  const { store, connect, persistence } = setup(t, { TMDB_API_KEY: 'env-only' });
  save(store, { GEMINI_API_KEY: 'saved-key' });
  const envelope = persistence.loadCredentialEnvelope();
  for (const [changes, issue] of [
    [{ ADMIN_DASHBOARD_SECRET: 'nuvio-admin:codex' }, 'weak-secret'],
    [{ ADMIN_DASHBOARD_SECRET: generateAdminSecret() }, 'unavailable'],
    [{ ADMIN_CREDENTIALS_KEY: 'invalid' }, 'unavailable']
  ]) {
    const locked = connect(changes).store;
    assert.equal(locked.snapshot().writable, false);
    assert.equal(locked.snapshot().wrapping, null);
    assert.equal(locked.snapshot().issue, issue);
    assert.equal(locked.get('TMDB_API_KEY'), 'env-only');
    assert.equal(locked.get('GEMINI_API_KEY'), '');
    assert.throws(() => save(locked, { GEMINI_API_KEY: 'discard' }), { status: 503 });
    assert.equal(persistence.loadCredentialEnvelope(), envelope);
  }
  assert.equal(connect().store.get('GEMINI_API_KEY'), 'saved-key');
  // Flip a byte in the authenticated ciphertext while retaining a valid format.
  const bytes = Buffer.from(envelope.slice(3), 'base64url');
  bytes[12] ^= 1;
  persistence.saveCredentialEnvelope(envelope, 'v1.' + bytes.toString('base64url'));
  assert.equal(connect().store.snapshot().issue, 'unavailable');
});

test('a dedicated wrapping key lets the operator rotate the dashboard passphrase', t => {
  const { store, connect } = setup(t, { ADMIN_CREDENTIALS_KEY: randomBytes(32).toString('base64url') });
  save(store, { TMDB_API_KEY: 'persisted-key' });
  const rotated = connect({ ADMIN_DASHBOARD_SECRET: generateAdminSecret() }).store;
  assert.equal(rotated.snapshot().writable, true);
  assert.equal(rotated.snapshot().wrapping, 'dedicated-key');
  assert.equal(rotated.get('TMDB_API_KEY'), 'persisted-key');
});
