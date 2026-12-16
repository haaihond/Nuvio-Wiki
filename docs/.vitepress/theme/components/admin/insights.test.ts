import { test } from 'node:test'
import assert from 'node:assert/strict'
import { clientCount, priorities, recent, totals } from './insights.ts'
import { capacityPercent, formatDate, formatDuration, formatPercent, responseTone } from './format.ts'
import type { AdminOverview, CredentialStatus } from './report.ts'

test('windows include the current bucket and never add unique clients across buckets', () => {
  const values = Array.from({ length: 120 }, (_, i) => ({ requests: i, uniqueClients: 3 }))
  const traffic = {
    minuteSeries: values, hourSeries: values.slice(-48), uniqueClients1h: 3, uniqueClients24h: 4,
    summary: { uniqueClientsLastHourCapped: true, uniqueClientsLast24HoursCapped: false }
  }
  assert.deepEqual(recent(traffic, '1h'), values.slice(60))
  assert.deepEqual(recent(traffic, '2h'), values)
  assert.deepEqual(recent(traffic, '24h'), values.slice(96))
  assert.deepEqual(recent(traffic, '48h'), values.slice(72))
  assert.equal(clientCount(traffic, '1h'), '3+')
  assert.equal(clientCount(traffic, '24h'), '4')
  assert.equal(clientCount({}, '24h'), '—')
})

test('latency and errors use request-weighted arithmetic, excluding missing samples', () => {
  assert.deepEqual(totals([
    { requests: 9, averageLatencyMs: 200, errors: 2, serverErrors: 1 },
    { requests: 1, averageLatencyMs: 20 },
    { requests: 2, averageLatencyMs: null, errors: 1 },
    { requests: 0, averageLatencyMs: 0 }
  ]), { requests: 12, errors: 3, serverErrors: 1, errorRate: .25, averageLatencyMs: 182, peak: 9, mean: 3 })
  assert.equal(totals([]).errorRate, null)
  assert.equal(totals([{}]).averageLatencyMs, null)
  assert.equal(totals([]).peak, null)
})

test('attention items use current observations and open actionable sections', () => {
  const minuteSeries = [{ serverErrors: 99 }, ...Array.from({ length: 59 }, () => ({})), { serverErrors: 2 }]
  const report: AdminOverview = {
    traffic: { minuteSeries },
    runtime: { disk: { used: 90, total: 100 } },
    knowledge: { loaded: false }, integrations: { gemini: true },
    serverLogs: { counts: { error: 1 } },
    pageFeedback: { byPage: [{ title: 'Second', notHelpful: 2 }, { title: 'First', notHelpful: 5 }] },
    setupDoctorFeedback: { summary: { notHelpful: 3 } }
  }
  const actions = priorities(report)
  assert.deepEqual(actions.map(action => action.target), [
    { tab: 'system' }, { tab: 'traffic', errors: true }, { tab: 'knowledge' }, { tab: 'logs', level: 'error' },
    { tab: 'feedback', source: 'pages' }, { tab: 'feedback', source: 'doctor' }
  ])
  assert.equal(actions[1].title, '2 server errors')
  assert.match(actions[4].detail, /First/)
  assert.equal(report.pageFeedback?.byPage?.[0].title, 'Second')
  assert.deepEqual(priorities({}), [])
})

test('partially configured providers point to the missing field, not disabled integrations', () => {
  const credentials: CredentialStatus = { writable: true, revision: 'r', issue: null, fields: {
    TRAKT_CLIENT_ID: 'environment', TRAKT_CLIENT_SECRET: 'missing',
    SIMKL_CLIENT_ID: 'missing', SIMKL_CLIENT_SECRET: 'missing',
    TURNSTILE_SITE_KEY: 'stored', TURNSTILE_SECRET_KEY: 'stored', PENGUPLAY_CREATION_KEY: 'stored'
  } }
  assert.deepEqual(priorities({ credentials }).map(a => a.target), [{ tab: 'keys', provider: 'trakt' }])
  const locked = priorities({ credentials: { ...credentials, writable: false, issue: 'weak-secret' } })
  assert.equal(locked.length, 1)
  assert.equal(locked[0].title, 'Key storage locked')
})

test('unavailable values, capped bars and status errors remain distinct', () => {
  assert.equal(capacityPercent({ used: 5, total: 0 }), null)
  assert.equal(capacityPercent({ used: 120, total: 100 }), 100)
  assert.equal(formatDate('not a date'), '—')
  assert.equal(formatPercent(null), '—')
  assert.equal(formatDuration(0), '0 ms')
  assert.equal(formatDuration(1350), '1.35 s')
  assert.equal(responseTone(404), 'warning')
  assert.equal(responseTone(502), 'danger')
})
