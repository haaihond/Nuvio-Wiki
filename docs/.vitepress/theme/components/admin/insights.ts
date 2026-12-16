import type { AdminOverview, Destination, TrafficOverview, TrafficPoint, TrafficWindow } from './report.ts'
import { capacityPercent, formatExactNumber } from './format.ts'

export function recent(traffic: TrafficOverview, window: TrafficWindow) {
  if (window === '1h' || window === '2h') return traffic.minuteSeries?.slice(window === '1h' ? -60 : -120) ?? []
  return traffic.hourSeries?.slice(window === '24h' ? -24 : -48) ?? []
}

// Percentages and latency must be weighted by requests, not by interval.
// Never add together per-bucket unique-client counts or average p95 samples.
export function totals(points: TrafficPoint[]) {
  let requests = 0, errors = 0, serverErrors = 0, duration = 0, measured = 0
  for (const point of points) {
    requests += point.requests ?? 0
    errors += point.errors ?? 0
    serverErrors += point.serverErrors ?? 0
    if (point.averageLatencyMs != null && point.requests) {
      measured += point.requests
      duration += point.averageLatencyMs * point.requests
    }
  }
  return {
    requests, errors, serverErrors,
    errorRate: requests ? errors / requests : null,
    averageLatencyMs: measured ? duration / measured : null,
    peak: points.length ? Math.max(...points.map(point => point.requests ?? 0)) : null,
    mean: points.length ? requests / points.length : null
  }
}

export function clientCount(traffic: TrafficOverview, range: '1h' | '24h') {
  const count = range === '1h' ? traffic.uniqueClients1h : traffic.uniqueClients24h
  const capped = range === '1h' ? traffic.summary?.uniqueClientsLastHourCapped : traffic.summary?.uniqueClientsLast24HoursCapped
  return formatExactNumber(count) + (capped && count != null ? '+' : '')
}

export interface Action {
  target: Destination
  tone: 'danger' | 'warning' | 'neutral'
  title: string
  detail: string
}

const plural = (value: number, noun: string) => formatExactNumber(value) + ' ' + noun + (value === 1 ? '' : 's')

export function priorities(report: AdminOverview): Action[] {
  const items: Action[] = []
  const disk = capacityPercent(report.runtime?.disk)
  if (report.credentials?.issue) {
    items.push({ target: { tab: 'keys' }, tone: 'warning', title: 'Key storage locked',
      detail: report.credentials.issue === 'weak-secret' ? 'A stronger admin secret is required' : 'Check server configuration' })
  }
  if (disk != null && disk >= 90) {
    items.push({ target: { tab: 'system' }, tone: 'danger', title: 'Storage running low', detail: disk.toFixed(1) + '% of disk space used' })
  }
  const lastHour = totals(recent(report.traffic || {}, '1h'))
  if (lastHour.serverErrors) {
    items.push({ target: { tab: 'traffic', errors: true }, tone: 'danger', title: plural(lastHour.serverErrors, 'server error'),
      detail: '5xx responses in the last hour' })
  }
  if (report.knowledge?.loaded === false && !report.knowledge?.rebuilding && report.integrations?.gemini) {
    items.push({ target: { tab: 'knowledge' }, tone: 'warning', title: 'Knowledge not loaded', detail: 'Check the active AI index' })
  }
  const failures = report.security?.failedAttempts ?? 0
  if (failures >= 3 || report.security?.rateLimitedAttempts) {
    items.push({ target: { tab: 'system' }, tone: 'warning', title: 'Check admin access',
      detail: plural(failures, 'failed sign-in') + ' since startup' })
  }
  const errors = report.serverLogs?.counts?.error ?? 0
  if (errors) items.push({ target: { tab: 'logs', level: 'error' }, tone: 'warning',
    title: plural(errors, 'error') + ' in logs', detail: 'Review recent server messages' })

  const keys = report.credentials
  if (keys?.writable) {
    const partials = [
      ['trakt', 'Trakt', ['TRAKT_CLIENT_ID', 'TRAKT_CLIENT_SECRET']],
      ['simkl', 'Simkl', ['SIMKL_CLIENT_ID', 'SIMKL_CLIENT_SECRET']],
      ['penguplay', 'PenguPlay', ['TURNSTILE_SITE_KEY', 'TURNSTILE_SECRET_KEY', 'PENGUPLAY_CREATION_KEY']]
    ] as const
    // A provider with nothing configured may be intentionally disabled.
    for (const [provider, name, fields] of partials) {
      const missing = fields.filter(key => keys.fields[key] === 'missing').length
      if (missing > 0 && missing < fields.length) items.push({
        target: { tab: 'keys', provider }, tone: 'neutral',
        title: 'Finish ' + name + ' setup', detail: plural(missing, 'credential') + ' missing'
      })
    }
  }
  const page = [...(report.pageFeedback?.byPage || [])]
    .sort((a, b) => (b.notHelpful ?? 0) - (a.notHelpful ?? 0))[0]
  if (page?.notHelpful) {
    items.push({ target: { tab: 'feedback', source: 'pages' }, tone: 'neutral',
      title: 'Review page feedback', detail: (page.title || page.page || 'Wiki page') + ' · ' + plural(page.notHelpful, 'negative vote') })
  }
  const doctor = report.setupDoctorFeedback?.summary?.notHelpful
  if (doctor) items.push({ target: { tab: 'feedback', source: 'doctor' }, tone: 'neutral',
    title: 'Review Setup Doctor', detail: plural(doctor, 'unhelpful result') })
  return items
}
