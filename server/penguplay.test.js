import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createPenguplayResultStore,
  createPenguplayUser,
  PENGUPLAY_CREATE_USER_URL,
  TURNSTILE_SITEVERIFY_URL,
  TurnstileError,
  verifyTurnstileToken
} from './penguplay.js';

function jsonResponse(data, { ok = true, status = 200, statusText = 'OK' } = {}) {
  return {
    ok,
    status,
    statusText,
    text: async () => JSON.stringify(data)
  };
}

test('keeps one-time PenguPlay results bounded and expiring', () => {
  let timestamp = 1_000;
  let receiptNumber = 0;
  const store = createPenguplayResultStore({
    resultTtlMs: 100,
    maxResults: 2,
    now: () => timestamp,
    generateReceipt: () => `${String(++receiptNumber).padStart(32, '0')}`
  });

  const first = store.issue('https://pengu.uk/first/manifest.json');
  const second = store.issue('https://pengu.uk/second/manifest.json');
  const third = store.issue('https://pengu.uk/third/manifest.json');

  assert.equal(store.read(first), null);
  assert.equal(store.read(second)?.manifestUrl, 'https://pengu.uk/second/manifest.json');
  assert.equal(store.consume(second)?.manifestUrl, 'https://pengu.uk/second/manifest.json');
  assert.equal(store.read(second), null);

  timestamp += 101;
  assert.equal(store.read(third), null);
});

test('verifies Turnstile server-side with the visitor IP, action, and hostname', async () => {
  let request;
  const result = await verifyTurnstileToken({
    secretKey: 'turnstile-secret',
    token: 'browser-token',
    remoteIp: '203.0.113.12',
    expectedAction: 'penguplay-create',
    expectedHostnames: ['nuvio.wiki'],
    fetchImpl: async (url, options) => {
      request = { url: url.toString(), options };
      return jsonResponse({
        success: true,
        action: 'penguplay-create',
        hostname: 'nuvio.wiki'
      });
    }
  });

  assert.equal(request.url, TURNSTILE_SITEVERIFY_URL);
  assert.equal(request.options.method, 'POST');
  const { idempotency_key, ...fields } = Object.fromEntries(new URLSearchParams(request.options.body));
  assert.match(idempotency_key, /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/);
  assert.deepEqual(fields, {
    secret: 'turnstile-secret',
    response: 'browser-token',
    remoteip: '203.0.113.12'
  });
  assert.equal(result.success, true);
});

const verification = { secretKey: 'secret', token: 'token', expectedHostnames: ['nuvio.wiki'] };
const valid = { success: true, action: 'penguplay-create', hostname: 'nuvio.wiki' };

test('retries transient Siteverify failures with the same UUID and a fresh timeout', async () => {
  const keys = new Set();
  for (const fail of [
    () => { throw new TypeError('connection lost'); },
    () => jsonResponse({}, { ok: false, status: 503 }),
    () => jsonResponse({ success: false, 'error-codes': ['internal-error'] })
  ]) {
    const attempts = [];
    const result = await verifyTurnstileToken({
      ...verification,
      fetchImpl: async (_url, options) => {
        attempts.push(options);
        return attempts.length === 1 ? fail() : jsonResponse(valid);
      }
    });
    assert.equal(result.success, true);
    assert.equal(attempts.length, 2);
    assert.equal(attempts[0].body, attempts[1].body);
    assert.ok(attempts[0].signal instanceof AbortSignal);
    assert.notEqual(attempts[0].signal, attempts[1].signal);
    keys.add(new URLSearchParams(attempts[0].body).get('idempotency_key'));
  }
  assert.equal(keys.size, 3, 'independent verifications must use different keys');
});

test('stops after one retry and validates the retry response too', async () => {
  for (const second of [
    { success: false, 'error-codes': ['internal-error'] },
    { ...valid, hostname: 'example.com' },
    { ...valid, action: 'different' }
  ]) {
    let calls = 0;
    await assert.rejects(verifyTurnstileToken({
      ...verification,
      fetchImpl: async () => {
        if (++calls === 1) throw new DOMException('timeout', 'TimeoutError');
        return jsonResponse(second);
      }
    }), TurnstileError);
    assert.equal(calls, 2);
  }
});

test('fails closed without retrying rejected tokens, configuration errors or malformed replies', async () => {
  for (const [data, reason, rejected] of [
    [{ success: false, 'error-codes': ['timeout-or-duplicate'] }, 'timeout-or-duplicate', true],
    [{ success: false, 'error-codes': ['invalid-input-response'] }, 'invalid-input-response', true],
    [{ ...valid, hostname: 'example.com' }, 'unexpected hostname', true],
    [{ ...valid, action: 'different' }, 'unexpected action', true],
    [{ success: false, 'error-codes': ['invalid-input-secret'] }, 'invalid-input-secret', false],
    [{ ...valid, success: 'false' }, 'invalid response', false],
    [{ ...valid, 'error-codes': ['private upstream text'] }, 'unknown error', false],
    [{ success: false, 'error-codes': ['internal-error', 'invalid-input-response'] }, 'unknown error', false]
  ]) {
    let calls = 0;
    await assert.rejects(verifyTurnstileToken({
      ...verification,
      fetchImpl: async () => {
        calls++;
        return jsonResponse(data);
      }
    }), { reason, rejected, retryable: false });
    assert.equal(calls, 1);
  }
});

test('creates a PenguPlay user server-to-server and receives the addon URL', async () => {
  let request;
  const result = await createPenguplayUser({
    creationKey: 'creation-secret',
    createdAt: '2026-08-20T00:00:00.000Z',
    fetchImpl: async (url, options) => {
      request = { url: url.toString(), options };
      return jsonResponse({
        status: 200,
        accessToken: 'personal-access-token',
        addonUrl: 'https://pengu.uk/personal/manifest.json'
      });
    }
  });

  assert.equal(request.url, PENGUPLAY_CREATE_USER_URL);
  assert.equal(request.options.headers.Authorization, undefined);
  assert.deepEqual(JSON.parse(request.options.body), {
    creation_key: 'creation-secret',
    data: {
      createdAt: '2026-08-20T00:00:00.000Z',
      createdFrom: 'nuvio.wiki'
    }
  });
  assert.deepEqual(result, {
    accessToken: 'personal-access-token',
    addonUrl: 'https://pengu.uk/personal/manifest.json'
  });
});
