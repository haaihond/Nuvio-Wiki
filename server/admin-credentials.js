// Server-only integration credentials. This is intentionally not an environment
// editor: neither the admin trigger nor hostnames, feature flags, filesystem
// paths or arbitrary variable names may be changed through the dashboard.
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { readCredentialEnvelope } from './admin-data.js';
import { ADMIN_SECRET_PREFIX, isStrongAdminSecret } from './admin.js';

const FIELDS = [
  'GEMINI_API_KEY', 'TMDB_API_KEY',
  'TRAKT_CLIENT_ID', 'TRAKT_CLIENT_SECRET',
  'SIMKL_CLIENT_ID', 'SIMKL_CLIENT_SECRET',
  'TURNSTILE_SITE_KEY', 'TURNSTILE_SECRET_KEY', 'PENGUPLAY_CREATION_KEY',
  'REMAPPER_API_KEY'
];
const CONTEXT = Buffer.from('nuvio-wiki:integration-credentials:v1');
const id = () => randomBytes(16).toString('base64url');
const record = value => Boolean(value && typeof value === 'object' && !Array.isArray(value));

export function adminDatabaseFile(env = process.env) {
  return env.ADMIN_DATA_DB_FILE
    ? resolve(env.ADMIN_DATA_DB_FILE)
    : join(import.meta.dirname, 'admin-data.sqlite');
}

function validValue(name, value) {
  if (typeof value !== 'string' || !/^[!-~]{1,512}$/.test(value)) return false;
  if (name === 'REMAPPER_API_KEY') return value.length >= 32;
  // These public identifiers also appear in browser-facing OAuth/widget flows.
  if (name.endsWith('_CLIENT_ID') || name === 'TURNSTILE_SITE_KEY') {
    return /^[A-Za-z0-9._~-]+$/.test(value);
  }
  return true;
}

function wrappingKey(env) {
  const admin = env.ADMIN_DASHBOARD_SECRET;
  // Do not open or save credentials with a weak or missing admin secret.
  if (!isStrongAdminSecret(admin) || admin.length < ADMIN_SECRET_PREFIX.length + 43) return null;
  let input = Buffer.from(admin);
  if (env.ADMIN_CREDENTIALS_KEY) {
    input = Buffer.from(env.ADMIN_CREDENTIALS_KEY, 'base64url');
    if (input.length !== 32 || input.toString('base64url') !== env.ADMIN_CREDENTIALS_KEY) {
      throw new Error('Invalid credentials encryption key.');
    }
  }
  return hkdfSync('sha256', input, Buffer.alloc(0), CONTEXT, 32);
}

function seal(key, data) {
  if (!Object.keys(data.values).length) return null;
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(CONTEXT);
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(data), 'utf8'), cipher.final()]);
  return 'v1.' + Buffer.concat([iv, ciphertext, cipher.getAuthTag()]).toString('base64url');
}

function open(key, envelope) {
  if (envelope === null) return { values: {}, geminiId: null };
  if (typeof envelope !== 'string' || envelope.length > 32_768 || !envelope.startsWith('v1.')) {
    throw new Error('Unknown credentials format.');
  }
  const bytes = Buffer.from(envelope.slice(3), 'base64url');
  if (bytes.length <= 28 || bytes.toString('base64url') !== envelope.slice(3)) {
    throw new Error('Invalid credentials record.');
  }
  const decipher = createDecipheriv('aes-256-gcm', key, bytes.subarray(0, 12));
  decipher.setAAD(CONTEXT);
  decipher.setAuthTag(bytes.subarray(-16));
  const plain = Buffer.concat([decipher.update(bytes.subarray(12, -16)), decipher.final()]);
  const { values, geminiId } = JSON.parse(plain.toString('utf8'));
  if (!record(values) || !Object.entries(values).every(([k, v]) => FIELDS.includes(k) && validValue(k, v))
    || (values.GEMINI_API_KEY ? !/^[A-Za-z0-9_-]{22}$/.test(geminiId) : geminiId !== null)) {
    throw new Error('Invalid credentials data.');
  }
  return { values, geminiId };
}

export class CredentialUpdateError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// No raw values in the public snapshot and no mutations of process.env.
// Each process normally reads once at boot; the supported backend is single
// process, just like its in-memory admin sessions and OAuth state.
export function createIntegrationCredentials({ persistence, env = process.env }) {
  const wrapping = env.ADMIN_CREDENTIALS_KEY ? 'dedicated-key' : 'admin-secret';
  const environment = Object.fromEntries(FIELDS.map(name => [name, env[name]?.trim() || '']));
  let key;
  let issue = null;
  let envelope = null;
  let data = { values: {}, geminiId: null };
  let revision = id();

  function load() {
    try {
      key = wrappingKey(env);
      if (!key) {
        issue = 'weak-secret';
        return;
      }
      envelope = persistence.loadCredentialEnvelope();
      data = open(key, envelope);
    } catch {
      // Never replace an unreadable record with an empty one.
      issue = 'unavailable';
      data = { values: {}, geminiId: null };
    }
    revision = id();
  }
  load();

  function snapshot() {
    const fields = Object.fromEntries(FIELDS.map(name => [
      name, environment[name] ? 'environment' : data.values[name] ? 'stored' : 'missing'
    ]));
    return { writable: !issue, issue, wrapping: issue ? null : wrapping, revision, fields };
  }

  function update(payload) {
    if (issue) throw new CredentialUpdateError(503, 'Credential storage is unavailable.');
    if (!record(payload) || Object.keys(payload).length !== 2 || typeof payload.revision !== 'string'
      || !record(payload.changes) || !Object.keys(payload.changes).length) {
      throw new CredentialUpdateError(400, 'Send a revision and at least one change.');
    }
    if (payload.revision !== revision) {
      throw new CredentialUpdateError(409, 'Credentials changed. Refresh and try again.');
    }

    const next = { ...data, values: { ...data.values } };
    for (const [name, value] of Object.entries(payload.changes)) {
      if (!FIELDS.includes(name)) throw new CredentialUpdateError(400, 'Unsupported credential.');
      if (environment[name]) {
        throw new CredentialUpdateError(409, 'Environment credentials are read-only.');
      }
      if (value === null && next.values[name]) delete next.values[name];
      else if (validValue(name, value)) next.values[name] = value;
      else throw new CredentialUpdateError(400, 'Invalid credential value.');
      // A local key may belong to a different project. Bind cache metadata to
      // an opaque random generation, never a hash or part of the submitted key.
      if (name === 'GEMINI_API_KEY' && value !== data.values[name]) {
        next.geminiId = value === null ? null : id();
      }
    }

    let encrypted;
    let saved;
    try {
      encrypted = seal(key, next);
      saved = persistence.saveCredentialEnvelope(envelope, encrypted);
    } catch {
      throw new CredentialUpdateError(503, 'Could not save credentials. No changes were applied.');
    }
    if (!saved) {
      load();
      throw new CredentialUpdateError(409, 'Credentials changed. Refresh and try again.');
    }
    data = next;
    envelope = encrypted;
    revision = id();
    return snapshot();
  }

  function get(name) {
    if (!FIELDS.includes(name)) throw new Error('Unknown integration credential.');
    return environment[name] || data.values[name] || '';
  }

  return Object.freeze({
    snapshot, update, get,
    gemini() {
      return {
        apiKey: get('GEMINI_API_KEY'),
        credentialId: environment.GEMINI_API_KEY ? null : data.geminiId
      };
    }
  });
}

// Independent maintenance commands must pick up dashboard keys too, without
// opening a writeable database or requiring an admin login when .env suffices.
export function readGeminiCredential(env = process.env) {
  const apiKey = env.GEMINI_API_KEY?.trim() || '';
  const file = adminDatabaseFile(env);
  if (apiKey || !existsSync(file)) return { apiKey, credentialId: null };
  const store = createIntegrationCredentials({
    env, persistence: { loadCredentialEnvelope: () => readCredentialEnvelope(file) }
  });
  return store.gemini();
}
