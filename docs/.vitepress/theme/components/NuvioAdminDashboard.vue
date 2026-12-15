<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch
} from 'vue'
import {
  Blocks, ChartNoAxesCombined, ChevronDown, ChevronRight, Cpu, LayoutDashboard,
  LogOut, MessageSquareText, RefreshCw, ScrollText, Search, ShieldCheck,
  TriangleAlert, X
} from '@lucide/vue'
import AdminRecords, { type RecordCell } from './admin/AdminRecords.vue'
import TrafficPlot, { type TrafficPoint } from './admin/TrafficPlot.vue'

type AdminTab = 'overview' | 'traffic' | 'feedback' | 'logs' | 'services' | 'system'
type TrafficWindow = 'minutes' | 'hours'

interface EndpointMetric {
  method?: string | null
  path?: string | null
  requests?: number | null
  errors?: number | null
  averageLatencyMs?: number | null
  p95LatencyMs?: number | null
  lastSeenAt?: string | null
}

interface RecentRequest {
  at?: string | null
  method?: string | null
  path?: string | null
  status?: number | null
  durationMs?: number | null
}

interface TrafficOverview {
  summary?: {
    uniqueClientsLastHourCapped?: boolean
    uniqueClientsLast24HoursCapped?: boolean
  }
  totalRequests?: number | null
  activeRequests?: number | null
  errorRate?: number | null
  averageLatencyMs?: number | null
  p95LatencyMs?: number | null
  uniqueClients1h?: number | null
  uniqueClients24h?: number | null
  statusCodes?: Record<string, number | null> | null
  minuteSeries?: TrafficPoint[] | null
  hourSeries?: TrafficPoint[] | null
  endpoints?: EndpointMetric[] | null
  recentRequests?: RecentRequest[] | null
}

interface MemoryMetric {
  rss?: number | null
  heapUsed?: number | null
  heapTotal?: number | null
  external?: number | null
}

interface CapacityMetric {
  used?: number | null
  total?: number | null
}

interface RuntimeOverview {
  startedAt?: string | null
  uptimeSeconds?: number | null
  environment?: string | null
  nodeVersion?: string | null
  platform?: string | null
  arch?: string | null
  cpuCount?: number | null
  loadAverage?: number[] | null
  memory?: MemoryMetric | null
  systemMemory?: CapacityMetric | null
  disk?: CapacityMetric | null
}

interface ContentOverview {
  pageCount?: number | null
  totalBytes?: number | null
  lastUpdatedAt?: string | null
}

interface KnowledgeOverview {
  model?: string | null
  mode?: string | null
  loaded?: boolean | null
  rebuilding?: boolean | null
  fileSearch?: Record<string, unknown> | null
  cache?: Record<string, unknown> | null
  content?: ContentOverview | null
}

interface SecurityOverview {
  idleTtlMs?: number | null
  rateLimitedAttempts?: number | null
  activeSessions?: number | null
  failedAttempts?: number | null
  lastFailedAt?: string | null
  currentSessionExpiresAt?: string | null
}

interface FeedbackBreakdown {
  id?: string | null
  label?: string | null
  total?: number | null
  helpful?: number | null
  notHelpful?: number | null
  helpRate?: number | null
}

interface FeedbackAnswer {
  id?: string | null
  label?: string | null
  value?: string | null
}

interface FeedbackRecord {
  at?: string | null
  helpful?: boolean | null
  area?: { id?: string | null; label?: string | null } | null
  platform?: { id?: string | null; label?: string | null } | null
  symptom?: { id?: string | null; label?: string | null } | null
  answers?: FeedbackAnswer[] | null
  results?: Array<{ id?: string | null; label?: string | null }> | null
  page?: string | null
}

interface SetupDoctorFeedback {
  summary?: {
    total?: number | null
    helpful?: number | null
    notHelpful?: number | null
    helpRate?: number | null
    retainedEntries?: number | null
    retentionLimit?: number | null
  } | null
  byArea?: FeedbackBreakdown[] | null
  byPlatform?: FeedbackBreakdown[] | null
  bySymptom?: FeedbackBreakdown[] | null
  recent?: FeedbackRecord[] | null
}

interface PageFeedbackBreakdown {
  page?: string | null
  title?: string | null
  total?: number | null
  helpful?: number | null
  notHelpful?: number | null
  helpRate?: number | null
  latestAt?: string | null
}

interface PageFeedbackOverview {
  summary?: {
    total?: number | null
    helpful?: number | null
    notHelpful?: number | null
    helpRate?: number | null
    retainedEntries?: number | null
    retentionLimit?: number | null
  } | null
  byPage?: PageFeedbackBreakdown[] | null
}

interface ServerLogEntry {
  id?: number | null
  at?: string | null
  level?: 'debug' | 'info' | 'warn' | 'error' | null
  message?: string | null
}

interface ServerLogsOverview {
  retainedEntries?: number | null
  retentionLimit?: number | null
  counts?: Record<string, number | null> | null
  entries?: ServerLogEntry[] | null
}

interface AdminOverview {
  generatedAt?: string | null
  traffic?: TrafficOverview | null
  runtime?: RuntimeOverview | null
  knowledge?: KnowledgeOverview | null
  integrations?: Record<string, boolean | null> | null
  security?: SecurityOverview | null
  pageFeedback?: PageFeedbackOverview | null
  setupDoctorFeedback?: SetupDoctorFeedback | null
  serverLogs?: ServerLogsOverview | null
}

class HttpError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

interface DashboardProps {
  visible?: boolean
}

const props = withDefaults(defineProps<DashboardProps>(), {
  visible: true
})

const emit = defineEmits<{
  (event: 'close'): void
  (event: 'logout'): void
}>()

const tabs = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'traffic', label: 'Traffic', icon: ChartNoAxesCombined },
  { id: 'feedback', label: 'Feedback', icon: MessageSquareText },
  { id: 'logs', label: 'Server logs', icon: ScrollText },
  { id: 'services', label: 'Services', icon: Blocks },
  { id: 'system', label: 'System', icon: Cpu }
] as const

const rootElement = ref<HTMLDialogElement | null>(null)
const closeButton = ref<HTMLButtonElement | null>(null)
const scrollArea = ref<HTMLElement | null>(null)
const activeTab = ref<AdminTab>('overview')
const trafficWindow = ref<TrafficWindow>('minutes')
const feedbackView = ref<'pages' | 'doctor'>('pages')
const logLevel = ref('all')
const logQuery = ref('')
const overview = ref<AdminOverview | null>(null)
const isLoading = ref(true)
const isRefreshing = ref(false)
const isLoggingOut = ref(false)
const logoutFailed = ref(false)
const sessionExpired = ref(false)
const adminError = ref('')
const lastSuccessfulAt = ref(0)

let mounted = false
let requestSequence = 0
let requestController: AbortController | undefined
let pollTimer: ReturnType<typeof setInterval> | undefined
let expiryTimer: ReturnType<typeof setTimeout> | undefined
let displayDeadline = 0
let previousFocus: HTMLElement | null = null
let previousBodyOverflow = ''
let ownsBodyScrollLock = false

const traffic = computed(() => overview.value?.traffic || {})
const runtime = computed(() => overview.value?.runtime || {})
const knowledge = computed(() => overview.value?.knowledge || {})
const security = computed(() => overview.value?.security || {})
const pageFeedback = computed(() => overview.value?.pageFeedback || {})
const feedback = computed(() => overview.value?.setupDoctorFeedback || {})
const feedbackSummary = computed(() => (feedbackView.value === 'pages'
  ? pageFeedback.value.summary
  : feedback.value.summary) || {})
const recentFeedback = computed(() => normalizeArray<FeedbackRecord>(feedback.value.recent))
const serverLogs = computed(() => overview.value?.serverLogs || {})
const logLevels = [
  { id: 'all', label: 'All levels' },
  { id: 'debug', label: 'Debug' },
  { id: 'info', label: 'Info' },
  { id: 'warn', label: 'Warnings' },
  { id: 'error', label: 'Errors' }
]
const visibleLogs = computed(() => {
  const query = logQuery.value.trim().toLocaleLowerCase()
  return normalizeArray<ServerLogEntry>(serverLogs.value.entries).filter(entry =>
    (logLevel.value === 'all' || (entry.level || 'info') === logLevel.value)
    && (!query || entry.message?.toLocaleLowerCase().includes(query))
  )
})

const minuteSeries = computed(() => normalizeArray<TrafficPoint>(traffic.value.minuteSeries))
const hourSeries = computed(() => normalizeArray<TrafficPoint>(traffic.value.hourSeries))
const chartSeries = computed(() =>
  trafficWindow.value === 'minutes' ? minuteSeries.value : hourSeries.value
)
const chartValues = computed(() => chartSeries.value
  .map(point => finiteNumber(point.requests))
  .filter((value): value is number => value !== null)
)
const chartPeak = computed(() =>
  chartValues.value.length ? Math.max(...chartValues.value) : null
)
const chartAverage = computed(() =>
  chartValues.value.length
    ? chartValues.value.reduce((sum, value) => sum + value, 0) / chartValues.value.length
    : null
)

const statusCodeEntries = computed(() => Object.entries(traffic.value.statusCodes || {})
  .map(([code, count]) => ({
    code: code === 'successful' ? 'Successful' : code,
    count: finiteNumber(count) ?? 0,
    tone: code === 'successful' ? 'success' : statusCodeTone(code)
  }))
  .filter(entry => entry.count >= 0)
  .sort((a, b) => b.count - a.count)
)
const totalStatusResponses = computed(() =>
  statusCodeEntries.value.reduce((total, entry) => total + entry.count, 0)
)

const integrationEntries = computed(() => Object.entries(overview.value?.integrations || {})
  .map(([key, enabled]) => ({ key, label: humanizeKey(key), enabled }))
  .sort((a, b) => a.label.localeCompare(b.label))
)
const knowledgeSections = computed(() => [
  { title: 'File search', entries: objectEntries(knowledge.value.fileSearch) },
  { title: 'Knowledge cache', entries: objectEntries(knowledge.value.cache) }
])
const knowledgeState = computed(() =>
  knowledge.value.rebuilding ? 'Rebuilding' : knowledge.value.loaded == null
    ? 'Unknown' : knowledge.value.loaded ? 'Ready' : 'Not loaded'
)

const requestRows = computed<RecordCell[][]>(() =>
  normalizeArray<RecentRequest>(traffic.value.recentRequests).map(request => [
    { value: request.path || 'Unknown route', monospace: true },
    request.method || '—',
    { value: String(request.status ?? '—'), tone: responseTone(request.status) },
    formatDuration(request.durationMs),
    formatDate(request.at, true)
  ])
)
const endpointRows = computed<RecordCell[][]>(() =>
  normalizeArray<EndpointMetric>(traffic.value.endpoints).map(endpoint => [
    { value: `${endpoint.method || '—'} ${endpoint.path || 'Unknown route'}`, monospace: true },
    formatExactNumber(endpoint.requests),
    { value: formatExactNumber(endpoint.errors), tone: endpoint.errors ? 'danger' : undefined },
    formatDuration(endpoint.averageLatencyMs),
    formatDuration(endpoint.p95LatencyMs),
    formatDate(endpoint.lastSeenAt, true)
  ])
)
const votes = (item: PageFeedbackBreakdown | FeedbackBreakdown) => [
  formatExactNumber(item.total),
  formatExactNumber(item.helpful),
  formatExactNumber(item.notHelpful),
  item.total ? formatPercent(item.helpRate) : '—'
]
const pageFeedbackRows = computed<RecordCell[][]>(() =>
  normalizeArray<PageFeedbackBreakdown>(pageFeedback.value.byPage).map(item => [
    { value: item.title || item.page || 'Unknown page', detail: item.title && item.page || undefined },
    ...votes(item),
    formatDate(item.latestAt, true)
  ])
)
const breakdowns = computed(() => [
  { name: 'Symptom', entries: feedback.value.bySymptom },
  { name: 'Platform', entries: feedback.value.byPlatform },
  { name: 'Area', entries: feedback.value.byArea }
].map(({ name, entries }) => ({
  name,
  rows: normalizeArray<FeedbackBreakdown>(entries).map(item => [
    item.label || 'Unknown', ...votes(item)
  ])
})))

function clientCount(hours: 1 | 24) {
  const count = hours === 1 ? traffic.value.uniqueClients1h : traffic.value.uniqueClients24h
  const capped = hours === 1
    ? traffic.value.summary?.uniqueClientsLastHourCapped
    : traffic.value.summary?.uniqueClientsLast24HoursCapped
  return formatExactNumber(count) + (capped && count != null ? '+' : '')
}

const overviewMetrics = computed(() => [
  ['Total requests', formatExactNumber(traffic.value.totalRequests)],
  ['In flight', formatExactNumber(traffic.value.activeRequests)],
  ['Error rate', formatPercent(traffic.value.errorRate)],
  ['Mean latency', formatDuration(traffic.value.averageLatencyMs)],
  ['P95 latency', formatDuration(traffic.value.p95LatencyMs)],
  ['Clients · 24h', clientCount(24)]
])

const resources = computed(() => {
  const { systemMemory, memory, disk, cpuCount, loadAverage } = runtime.value
  const heap = { used: memory?.heapUsed, total: memory?.heapTotal }
  const metrics = [
    { label: 'System memory', data: systemMemory },
    { label: 'Node heap', data: heap },
    ...(disk ? [{ label: 'Storage', data: disk }] : [])
  ].map(({ label, data }) => ({
    label,
    percent: capacityPercent(data),
    detail: `${formatBytes(data?.used)} of ${formatBytes(data?.total)}`
  }))
  const load = finiteNumber(loadAverage?.[0])
  metrics.push({
    label: 'Load per CPU',
    percent: load !== null && cpuCount && cpuCount > 0 ? (load / cpuCount) * 100 : null,
    detail: `${formatExactNumber(cpuCount)} logical CPUs`
  })
  return metrics
})

async function requestJson<T>(url: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(url, {
    method: 'GET',
    credentials: 'same-origin',
    cache: 'no-store',
    headers: { Accept: 'application/json' },
    signal
  })

  if (!response.ok) {
    throw new HttpError(response.status, `${url} returned HTTP ${response.status}`)
  }

  return await response.json() as T
}

async function refreshDashboard(manual = false) {
  if (!props.visible || isLoggingOut.value || logoutFailed.value || typeof window === 'undefined') return

  const sequence = ++requestSequence
  requestController?.abort()
  const controller = new AbortController()
  requestController = controller

  isLoading.value = !overview.value
  isRefreshing.value = manual || !!overview.value
  const started = Date.now()
  const timeout = setTimeout(() => controller.abort(), 20_000)

  try {
    const snapshot = await requestJson<AdminOverview>('/api/admin/overview', controller.signal)
    if (sequence !== requestSequence) return
    if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) {
      throw new Error('Invalid admin overview')
    }
    overview.value = snapshot
    sessionExpired.value = false
    adminError.value = ''
    lastSuccessfulAt.value = Date.now()
    scheduleDisplayExpiry(snapshot, started)
  } catch (error) {
    if (sequence !== requestSequence) return
    if (error instanceof HttpError && [401, 403, 404].includes(error.status)) {
      expireDisplay()
    } else {
      adminError.value = overview.value
        ? 'Could not refresh the dashboard. The last report is still shown.'
        : 'No report is available. Check the connection and try again.'
    }
  } finally {
    clearTimeout(timeout)
    if (sequence === requestSequence) {
      requestController = undefined
      isLoading.value = false
      isRefreshing.value = false
    }
  }
}

// Hide cached diagnostics even offline. Only the server can authorize a new report.
function scheduleDisplayExpiry(snapshot: AdminOverview, started: number) {
  clearTimeout(expiryTimer)
  const { idleTtlMs, currentSessionExpiresAt } = snapshot.security || {}
  const serverTime = Date.parse(snapshot.generatedAt || '')
  const remaining = Date.parse(currentSessionExpiresAt || '') - serverTime
  const lifetime = Math.min(
    idleTtlMs ?? Infinity,
    Number.isFinite(remaining) ? remaining : Infinity
  )
  if (!Number.isFinite(lifetime)) {
    displayDeadline = 0
    return
  }
  displayDeadline = started + lifetime
  expiryTimer = setTimeout(expireDisplay, Math.max(0, displayDeadline - Date.now()))
}

function expireDisplay() {
  clearPrivateState()
  sessionExpired.value = true
  nextTick(() => closeButton.value?.focus())
}

function clearPrivateState() {
  stopPolling()
  clearTimeout(expiryTimer)
  displayDeadline = 0
  requestSequence++
  requestController?.abort()
  requestController = undefined
  isLoading.value = false
  isRefreshing.value = false
  overview.value = null
  adminError.value = ''
  logLevel.value = 'all'
  logQuery.value = ''
}

async function logout() {
  if (isLoggingOut.value) return
  isLoggingOut.value = true
  logoutFailed.value = false
  sessionExpired.value = true
  clearPrivateState()
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 20_000)

  try {
    const response = await fetch('/api/admin/session', {
      method: 'DELETE',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { Accept: 'application/json' },
      keepalive: true,
      signal: controller.signal
    })
    if (response.status !== 204 || response.redirected) throw new Error('Sign-out not confirmed')
    if (mounted) emit('logout')
  } catch {
    // Never redisplay the last report or imply a session was revoked after a failed request.
    logoutFailed.value = true
    nextTick(() => closeButton.value?.focus())
  } finally {
    clearTimeout(timeout)
    isLoggingOut.value = false
  }
}

function selectTab(tab: AdminTab) {
  activeTab.value = tab
  nextTick(() => {
    rootElement.value?.querySelector<HTMLButtonElement>(`#admin-tab-${tab}`)?.focus()
    if (scrollArea.value) scrollArea.value.scrollTop = 0
  })
}

function onTabKeydown(event: KeyboardEvent, index: number) {
  const keys = ['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Home', 'End']
  if (!keys.includes(event.key)) return
  event.preventDefault()
  const direction = ['ArrowDown', 'ArrowRight'].includes(event.key) ? 1 : -1
  const next = event.key === 'Home' ? 0
    : event.key === 'End' ? tabs.length - 1
    : (index + direction + tabs.length) % tabs.length
  selectTab(tabs[next].id)
}

function close() {
  emit('close')
}

function onDialogKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    event.preventDefault()
    close()
    return
  }

  if (event.key !== 'Tab' || !rootElement.value) return
  const focusable = [...rootElement.value.querySelectorAll<HTMLElement>(
    'a[href], button, select, input, summary, [tabindex]'
  )].filter(element =>
    element.tabIndex >= 0 && !element.matches(':disabled') && element.getClientRects().length > 0
  )

  if (!focusable.length) return
  const first = focusable[0]
  const last = focusable[focusable.length - 1]
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault()
    last.focus()
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault()
    first.focus()
  }
}

function startPolling() {
  stopPolling()
  if (!props.visible || sessionExpired.value || typeof document === 'undefined') return
  if (document.visibilityState !== 'visible') return
  pollTimer = setInterval(() => {
    if (!isLoading.value && !isRefreshing.value) refreshDashboard()
  }, 30_000)
}

function stopPolling() {
  if (pollTimer) clearInterval(pollTimer)
  pollTimer = undefined
}

function handleDocumentVisibility() {
  if (document.visibilityState === 'hidden') {
    stopPolling()
    return
  }

  if (props.visible && !sessionExpired.value) {
    if (displayDeadline && Date.now() >= displayDeadline) {
      expireDisplay()
      return
    }
    if (Date.now() - lastSuccessfulAt.value >= 30_000) refreshDashboard()
    startPolling()
  }
}

function activateDashboard() {
  if (typeof document === 'undefined') return
  previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
  if (document.body.style.overflow !== 'hidden') {
    previousBodyOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    ownsBodyScrollLock = true
  }
  nextTick(() => {
    const dialog = rootElement.value
    if (!dialog || !props.visible) return
    if (!dialog.open) dialog.showModal()
    closeButton.value?.focus()
  })
  refreshDashboard()
  startPolling()
}

function deactivateDashboard() {
  clearPrivateState()
  rootElement.value?.close()
  if (typeof document !== 'undefined' && ownsBodyScrollLock) {
    document.body.style.overflow = previousBodyOverflow
    ownsBodyScrollLock = false
  }
  previousFocus?.focus()
  previousFocus = null
}

function normalizeArray<T>(value: T[] | null | undefined): T[] {
  return Array.isArray(value) ? value : []
}

function finiteNumber(value: unknown): number | null {
  const number = typeof value === 'number' ? value : Number.NaN
  return Number.isFinite(number) ? number : null
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

function normalizedPercent(value: unknown): number | null {
  const number = finiteNumber(value)
  if (number === null) return null
  return clamp(Math.abs(number) <= 1 ? number * 100 : number, 0, 100)
}

function capacityPercent(value: CapacityMetric | null | undefined): number | null {
  const used = finiteNumber(value?.used)
  const total = finiteNumber(value?.total)
  if (used === null || total === null || total <= 0) return null
  return clamp((used / total) * 100, 0, 100)
}

function formatNumber(value: unknown, maximumFractionDigits = 0) {
  const number = finiteNumber(value)
  if (number === null) return '—'
  return new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits }).format(number)
}

const numberFormatter = new Intl.NumberFormat()

function formatExactNumber(value: unknown) {
  const number = finiteNumber(value)
  return number === null ? '—' : numberFormatter.format(number)
}

function formatPercent(value: unknown) {
  const percent = normalizedPercent(value)
  return percent === null ? '—' : `${percent.toFixed(percent >= 10 ? 1 : 2)}%`
}

function formatDuration(value: unknown) {
  const milliseconds = finiteNumber(value)
  if (milliseconds === null) return '—'
  if (milliseconds >= 1_000) return `${(milliseconds / 1_000).toFixed(milliseconds >= 10_000 ? 1 : 2)} s`
  return `${Math.round(milliseconds)} ms`
}

function formatBytes(value: unknown) {
  const bytes = finiteNumber(value)
  if (bytes === null) return '—'
  if (bytes === 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  const index = clamp(Math.floor(Math.log(Math.abs(bytes)) / Math.log(1024)), 0, units.length - 1)
  return `${(bytes / (1024 ** index)).toFixed(index > 1 ? 1 : 0)} ${units[index]}`
}

function formatUptime(value: unknown) {
  const seconds = finiteNumber(value)
  if (seconds === null || seconds < 0) return '—'
  const days = Math.floor(seconds / 86_400)
  const hours = Math.floor((seconds % 86_400) / 3_600)
  const minutes = Math.floor((seconds % 3_600) / 60)
  if (days) return `${days}d ${hours}h ${minutes}m`
  if (hours) return `${hours}h ${minutes}m`
  return `${minutes}m`
}

const dateOptions: Intl.DateTimeFormatOptions = {
  month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
}
const dateFormatter = new Intl.DateTimeFormat(undefined, dateOptions)
const preciseDateFormatter = new Intl.DateTimeFormat(undefined, { ...dateOptions, second: '2-digit' })

function formatDate(value: unknown, includeSeconds = false) {
  if (typeof value !== 'string' || !value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return (includeSeconds ? preciseDateFormatter : dateFormatter).format(date)
}

function humanizeKey(value: string) {
  if (value === 'tmdb' || value === 'simkl') return value.toUpperCase()
  return value
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .toLowerCase()
    .replace(/^\w/, (character) => character.toUpperCase())
}

function formatUnknown(value: unknown): string {
  if (value === null || value === undefined) return '—'
  if (typeof value === 'boolean') return value ? 'Yes' : 'No'
  if (typeof value === 'number') return formatExactNumber(value)
  if (typeof value === 'string') return value || '—'
  if (Array.isArray(value)) return value.map(formatUnknown).join(', ') || '—'
  if (typeof value === 'object') {
    return Object.entries(value as Record<string, unknown>)
      .slice(0, 3)
      .map(([key, nested]) => `${humanizeKey(key)}: ${formatUnknown(nested)}`)
      .join(' · ') || '—'
  }
  return String(value)
}

function objectEntries(value: Record<string, unknown> | null | undefined) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return []
  return Object.entries(value).slice(0, 10).map(([key, entryValue]) => ({
    key,
    label: humanizeKey(key),
    value: key.endsWith('At') ? formatDate(entryValue) : formatUnknown(entryValue)
  }))
}

function statusCodePercent(count: number) {
  if (!totalStatusResponses.value) return 0
  return clamp((count / totalStatusResponses.value) * 100, 0, 100)
}

function statusCodeTone(code: string) {
  const first = Number.parseInt(code.charAt(0), 10)
  if (first === 2 || first === 3) return 'success'
  if (first === 4) return 'warning'
  if (first === 5) return 'danger'
  return 'neutral'
}

function responseTone(value: unknown) {
  const status = finiteNumber(value)
  if (status === null) return 'neutral'
  if (status >= 500) return 'danger'
  if (status >= 400) return 'warning'
  if (status >= 200 && status < 400) return 'success'
  return 'neutral'
}

watch(() => props.visible, (visible) => {
  if (!mounted) return
  if (visible) activateDashboard()
  else deactivateDashboard()
})

watch(sessionExpired, (expired) => {
  if (expired) stopPolling()
  else if (props.visible) startPolling()
})

onMounted(() => {
  mounted = true
  document.addEventListener('visibilitychange', handleDocumentVisibility)
  if (props.visible) activateDashboard()
})

onBeforeUnmount(() => {
  mounted = false
  deactivateDashboard()
  document.removeEventListener('visibilitychange', handleDocumentVisibility)
})
</script>

<template>
  <Teleport to="body">
    <dialog
      v-if="visible"
      ref="rootElement"
      class="wiki-tool not-prose admin-dialog"
      aria-labelledby="admin-title"
      aria-modal="true"
      @keydown.stop="onDialogKeydown"
      @keyup.stop
      @cancel.prevent="close"
    >
      <div class="workspace">
        <header class="topbar">
          <h1 id="admin-title"><ShieldCheck :size="21" aria-hidden="true" /> Nuvio Wiki admin</h1>
          <div class="freshness tool-hint" role="status">
            <template v-if="isLoggingOut">Signing out…</template>
            <template v-else-if="logoutFailed">Sign-out unconfirmed</template>
            <template v-else-if="sessionExpired">Sign-in required</template>
            <template v-else-if="isLoading">Loading dashboard…</template>
            <template v-else-if="isRefreshing">Refreshing…</template>
            <template v-else-if="adminError && !overview">Report unavailable</template>
            <template v-else-if="overview?.generatedAt">
              {{ adminError ? 'Last report' : 'Updated' }}
              <time :datetime="overview.generatedAt">{{ formatDate(overview.generatedAt, true) }}</time>
            </template>
          </div>
          <div class="actions">
            <button
              type="button"
              class="tool-btn refresh"
              :disabled="isLoading || isRefreshing || sessionExpired || isLoggingOut"
              aria-label="Refresh dashboard"
              title="Refresh dashboard"
              @click="refreshDashboard(true)"
            >
              <RefreshCw :class="{ spinning: isRefreshing }" aria-hidden="true" />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              class="tool-btn sign-out"
              :disabled="isLoggingOut"
              aria-label="Sign out"
              title="Sign out"
              @click="logout"
            >
              <LogOut aria-hidden="true" />
              <span>Sign out</span>
            </button>
            <button
              ref="closeButton"
              type="button"
              class="tool-btn tool-btn--quiet close"
              aria-label="Close admin dashboard"
              title="Close admin dashboard"
              @click="close"
            >
              <X aria-hidden="true" />
            </button>
          </div>
        </header>

        <template v-if="overview">
          <div class="tabs" role="tablist" aria-label="Dashboard sections">
            <button
              v-for="(tab, index) in tabs"
              :id="`admin-tab-${tab.id}`"
              :key="tab.id"
              type="button"
              role="tab"
              :aria-selected="activeTab === tab.id"
              aria-controls="admin-panel"
              :tabindex="activeTab === tab.id ? 0 : -1"
              @click="selectTab(tab.id)"
              @keydown="onTabKeydown($event, index)"
            >
              <component :is="tab.icon" :size="16" aria-hidden="true" />
              {{ tab.label }}
            </button>
          </div>

          <div
            id="admin-panel"
            ref="scrollArea"
            role="tabpanel"
            :aria-labelledby="`admin-tab-${activeTab}`"
            :aria-busy="isRefreshing"
            tabindex="0"
          >
            <div class="panel-body tool-stack">
              <div v-if="adminError" class="alert" role="alert">
                <TriangleAlert :size="16" aria-hidden="true" />
                <span>{{ adminError }}</span>
                <button class="tool-btn tool-btn--sm" type="button" :disabled="isRefreshing" @click="refreshDashboard(true)">
                  Retry
                </button>
              </div>

              <dl v-if="activeTab === 'overview'" class="metrics tool-panel overview-metrics">
                <div v-for="[label, value] in overviewMetrics" :key="label">
                  <dt>{{ label }}</dt>
                  <dd>{{ value }}</dd>
                </div>
              </dl>

              <div v-if="activeTab === 'overview' || activeTab === 'system'" class="columns" :class="{ 'wide-first': activeTab === 'overview' }">
                <section v-if="activeTab === 'overview'" class="tool-panel tool-stack">
                  <div class="split">
                    <h2>Request activity</h2>
                    <span class="tool-hint">Last 24 minutes</span>
                  </div>
                  <TrafficPlot :points="minuteSeries.slice(-24)" interval="minutes" compact />
                </section>
                <section class="tool-panel tool-stack">
                  <h2>Resource use</h2>
                  <ul class="resources">
                    <li v-for="resource in resources" :key="resource.label">
                      <div class="split">
                        <span>{{ resource.label }}</span>
                        <span class="tool-hint">{{ resource.detail }}</span>
                        <strong>{{ resource.percent === null ? '—' : `${resource.percent.toFixed(1)}%` }}</strong>
                      </div>
                      <div v-if="resource.percent !== null" class="track" aria-hidden="true">
                        <i :style="{ width: `${Math.min(100, resource.percent)}%` }"></i>
                      </div>
                    </li>
                  </ul>
                </section>
                <section v-if="activeTab === 'system'" class="tool-panel tool-stack">
                  <h2>Process memory</h2>
                  <dl class="facts">
                    <div><dt>Resident set</dt><dd>{{ formatBytes(runtime.memory?.rss) }}</dd></div>
                    <div><dt>Heap used</dt><dd>{{ formatBytes(runtime.memory?.heapUsed) }}</dd></div>
                    <div><dt>Allocated heap</dt><dd>{{ formatBytes(runtime.memory?.heapTotal) }}</dd></div>
                    <div><dt>External memory</dt><dd>{{ formatBytes(runtime.memory?.external) }}</dd></div>
                  </dl>
                </section>
              </div>

              <template v-if="activeTab === 'traffic'">
                <section class="tool-panel tool-stack">
                  <div class="split">
                    <h2>Request volume</h2>
                    <div class="switch" role="group" aria-label="Traffic chart time range">
                      <button type="button" :aria-pressed="trafficWindow === 'minutes'" @click="trafficWindow = 'minutes'">Minutes</button>
                      <button type="button" :aria-pressed="trafficWindow === 'hours'" @click="trafficWindow = 'hours'">Hours</button>
                    </div>
                  </div>
                  <TrafficPlot :points="chartSeries" :interval="trafficWindow" />
                  <dl class="metrics">
                    <div><dt>Peak requests</dt><dd>{{ formatExactNumber(chartPeak) }}</dd></div>
                    <div><dt>Mean per interval</dt><dd>{{ formatNumber(chartAverage, 1) }}</dd></div>
                    <div><dt>Mean latency</dt><dd>{{ formatDuration(traffic.averageLatencyMs) }}</dd></div>
                    <div><dt>P95 latency</dt><dd>{{ formatDuration(traffic.p95LatencyMs) }}</dd></div>
                  </dl>
                </section>
                <div class="columns">
                  <section class="tool-panel tool-stack">
                    <div class="split">
                      <h2>HTTP responses</h2>
                      <span class="tool-hint">{{ formatExactNumber(totalStatusResponses) }} total</span>
                    </div>
                    <ul v-if="statusCodeEntries.length" class="responses">
                      <li v-for="entry in statusCodeEntries" :key="entry.code">
                        <span :class="entry.tone">{{ entry.code }}</span>
                        <div class="track" :class="entry.tone" aria-hidden="true">
                          <i :style="{ width: `${statusCodePercent(entry.count)}%` }"></i>
                        </div>
                        <strong>{{ formatExactNumber(entry.count) }}</strong>
                        <span class="tool-hint">{{ statusCodePercent(entry.count).toFixed(1) }}%</span>
                      </li>
                    </ul>
                    <p v-else class="tool-hint">No response codes recorded.</p>
                  </section>
                  <section class="tool-panel tool-stack">
                    <h2>Client activity</h2>
                    <dl class="facts">
                      <div><dt>Unique clients · 1h</dt><dd>{{ clientCount(1) }}</dd></div>
                      <div><dt>Unique clients · 24h</dt><dd>{{ clientCount(24) }}</dd></div>
                      <div><dt>Total requests</dt><dd>{{ formatExactNumber(traffic.totalRequests) }}</dd></div>
                      <div><dt>In flight</dt><dd>{{ formatExactNumber(traffic.activeRequests) }}</dd></div>
                      <div><dt>Error rate</dt><dd>{{ formatPercent(traffic.errorRate) }}</dd></div>
                    </dl>
                  </section>
                </div>
                <section class="tool-panel tool-stack">
                  <div class="split">
                    <h2>Endpoint performance</h2>
                    <span class="tool-hint">{{ endpointRows.length }} endpoints</span>
                  </div>
                  <AdminRecords
                    title="Endpoint performance"
                    :headings="['Endpoint', 'Requests', 'Errors', 'Mean', 'P95', 'Last seen']"
                    :rows="endpointRows"
                    empty="No requests recorded yet."
                  />
                </section>
              </template>

              <section v-if="activeTab === 'overview' || activeTab === 'traffic'" class="tool-panel tool-stack">
                <div class="split">
                  <h2>Recent requests</h2>
                  <button v-if="activeTab === 'overview'" class="tool-btn tool-btn--sm tool-btn--quiet" type="button" @click="selectTab('traffic')">
                    View traffic <ChevronRight aria-hidden="true" />
                  </button>
                  <span v-else class="tool-hint">{{ requestRows.length }} records</span>
                </div>
                <AdminRecords
                  title="Recent requests"
                  :headings="['Path', 'Method', 'Status', 'Duration', 'Time']"
                  :rows="activeTab === 'overview' ? requestRows.slice(0, 8) : requestRows"
                  empty="No recent requests."
                />
              </section>

              <template v-if="activeTab === 'feedback'">
                <section class="tool-panel tool-stack">
                  <div class="split">
                    <h2>Reader feedback</h2>
                    <div class="switch" role="group" aria-label="Feedback source">
                      <button type="button" :aria-pressed="feedbackView === 'pages'" @click="feedbackView = 'pages'">Wiki pages</button>
                      <button type="button" :aria-pressed="feedbackView === 'doctor'" @click="feedbackView = 'doctor'">Setup Doctor</button>
                    </div>
                  </div>
                  <dl class="metrics">
                    <div><dt>Responses</dt><dd>{{ formatExactNumber(feedbackSummary.total) }}</dd></div>
                    <div><dt>Helpful</dt><dd>{{ formatExactNumber(feedbackSummary.helpful) }}</dd></div>
                    <div><dt>Needs work</dt><dd>{{ formatExactNumber(feedbackSummary.notHelpful) }}</dd></div>
                    <div><dt>Help rate</dt><dd>{{ feedbackSummary.total ? formatPercent(feedbackSummary.helpRate) : '—' }}</dd></div>
                  </dl>
                  <p class="tool-hint">
                    {{ formatExactNumber(feedbackSummary.retainedEntries) }} of {{ formatExactNumber(feedbackSummary.retentionLimit) }}
                    anonymous responses retained.
                  </p>
                </section>

                <section v-if="feedbackView === 'pages'" class="tool-panel tool-stack">
                  <div class="split">
                    <h2>Results by page</h2>
                    <span class="tool-hint">{{ pageFeedbackRows.length }} pages</span>
                  </div>
                  <AdminRecords
                    title="Results by page"
                    :headings="['Page', 'Responses', 'Helpful', 'Needs work', 'Help rate', 'Latest']"
                    :rows="pageFeedbackRows"
                    empty="No page feedback yet."
                  />
                </section>
                <template v-else>
                  <section v-for="group in breakdowns" :key="group.name" class="tool-panel tool-stack">
                    <h2>Results by {{ group.name.toLowerCase() }}</h2>
                    <AdminRecords
                      :title="`Setup Doctor results by ${group.name.toLowerCase()}`"
                      :headings="[group.name, 'Responses', 'Helpful', 'Needs work', 'Help rate']"
                      :rows="group.rows"
                      empty="No Setup Doctor feedback yet."
                    />
                  </section>
                  <section class="tool-panel tool-stack">
                    <div class="split">
                      <h2>Recent answers and diagnoses</h2>
                      <span class="tool-hint">{{ recentFeedback.length }} records</span>
                    </div>
                    <div v-if="recentFeedback.length" class="feedback">
                      <details v-for="(record, index) in recentFeedback" :key="`${record.at || index}-${record.symptom?.id}`">
                        <summary>
                          <span :class="record.helpful ? 'success' : 'warning'">{{ record.helpful ? 'Helpful' : 'Needs work' }}</span>
                          <strong>{{ record.symptom?.label || 'Unknown symptom' }}</strong>
                          <span class="tool-hint">{{ record.platform?.label || 'Unknown platform' }}</span>
                          <time class="tool-hint" :datetime="record.at || undefined">{{ formatDate(record.at, true) }}</time>
                          <ChevronDown :size="17" aria-hidden="true" />
                        </summary>
                        <div class="context tool-stack">
                          <dl class="facts">
                            <div><dt>Area</dt><dd>{{ record.area?.label || '—' }}</dd></div>
                            <div><dt>Page</dt><dd><code>{{ record.page || '—' }}</code></dd></div>
                            <div v-for="answer in record.answers" :key="answer.id || answer.label || ''">
                              <dt>{{ answer.label || answer.id }}</dt><dd>{{ answer.value || '—' }}</dd>
                            </div>
                          </dl>
                          <div>
                            <h3>Diagnoses shown</h3>
                            <ol v-if="record.results?.length">
                              <li v-for="item in record.results" :key="item.id || item.label || ''">{{ item.label || item.id }}</li>
                            </ol>
                            <p v-else class="tool-hint">No diagnoses recorded.</p>
                          </div>
                        </div>
                      </details>
                    </div>
                    <p v-else class="tool-hint">No answers recorded.</p>
                  </section>
                </template>
              </template>

              <section v-if="activeTab === 'logs'" class="tool-panel tool-stack">
                <div class="split">
                  <h2>Server logs</h2>
                  <span class="tool-hint">
                    {{ formatExactNumber(serverLogs.retainedEntries) }} of {{ formatExactNumber(serverLogs.retentionLimit) }}
                    lines retained
                  </span>
                </div>
                <div class="log-filters">
                  <div class="search">
                    <Search :size="16" aria-hidden="true" />
                    <input
                      v-model="logQuery"
                      type="search"
                      class="tool-input"
                      placeholder="Filter log messages"
                      aria-label="Filter log messages"
                      autocomplete="off"
                      autocorrect="off"
                      :spellcheck="false"
                    />
                  </div>
                  <select v-model="logLevel" class="tool-input" aria-label="Log level">
                    <option v-for="level in logLevels" :key="level.id" :value="level.id">
                      {{ level.label }} ({{ formatExactNumber(level.id === 'all' ? serverLogs.retainedEntries : serverLogs.counts?.[level.id]) }})
                    </option>
                  </select>
                </div>
                <div class="split">
                  <p class="tool-hint" role="status">
                    {{ visibleLogs.length }} matching {{ visibleLogs.length === 1 ? 'line' : 'lines' }} · Newest first
                  </p>
                  <button
                    v-if="logQuery || logLevel !== 'all'"
                    type="button"
                    class="tool-btn tool-btn--quiet tool-btn--sm"
                    @click="logQuery = ''; logLevel = 'all'"
                  >
                    Clear filters
                  </button>
                </div>
                <ul v-if="visibleLogs.length" class="log-lines" aria-label="Recent server logs">
                  <li v-for="(entry, index) in visibleLogs" :key="entry.id ?? index">
                    <time :datetime="entry.at || undefined" class="tool-hint">{{ formatDate(entry.at, true) }}</time>
                    <span :class="entry.level || 'info'">{{ entry.level || 'info' }}</span>
                    <code>{{ entry.message || '—' }}</code>
                  </li>
                </ul>
                <p v-else-if="logQuery || logLevel !== 'all'" class="tool-hint">No logs match these filters.</p>
                <p v-else class="tool-hint">No server output recorded yet.</p>
              </section>

              <div v-if="activeTab === 'services'" class="columns">
                <section class="tool-panel tool-stack">
                  <div class="split">
                    <h2>Integrations</h2>
                    <span class="tool-hint">{{ integrationEntries.filter(item => item.enabled).length }} configured</span>
                  </div>
                  <dl v-if="integrationEntries.length" class="facts">
                    <div v-for="item in integrationEntries" :key="item.key">
                      <dt>{{ item.label }}</dt>
                      <dd :class="item.enabled ? 'success' : 'tool-muted'">
                        {{ item.enabled == null ? 'Unknown' : item.enabled ? 'Configured' : 'Not configured' }}
                      </dd>
                    </div>
                  </dl>
                  <p v-else class="tool-hint">No integration details reported.</p>
                </section>
                <section class="tool-panel tool-stack">
                  <div class="split">
                    <h2>AI knowledge</h2>
                    <span :class="{ success: knowledgeState === 'Ready', warning: knowledge.rebuilding }">{{ knowledgeState }}</span>
                  </div>
                  <dl class="facts">
                    <div><dt>Model</dt><dd>{{ knowledge.model || '—' }}</dd></div>
                    <div><dt>Mode</dt><dd>{{ knowledge.mode || '—' }}</dd></div>
                    <div><dt>Indexed pages</dt><dd>{{ formatExactNumber(knowledge.content?.pageCount) }}</dd></div>
                    <div><dt>Content size</dt><dd>{{ formatBytes(knowledge.content?.totalBytes) }}</dd></div>
                    <div><dt>Updated</dt><dd>{{ formatDate(knowledge.content?.lastUpdatedAt) }}</dd></div>
                  </dl>
                </section>
                <section v-for="group in knowledgeSections" :key="group.title" class="tool-panel tool-stack">
                  <h2>{{ group.title }}</h2>
                  <dl v-if="group.entries.length" class="facts">
                    <div v-for="item in group.entries" :key="item.key">
                      <dt>{{ item.label }}</dt>
                      <dd>{{ item.value }}</dd>
                    </div>
                  </dl>
                  <p v-else class="tool-hint">No diagnostics reported.</p>
                </section>
              </div>

              <div v-if="activeTab === 'system'" class="columns">
                <section class="tool-panel tool-stack">
                  <h2>Runtime</h2>
                  <dl class="facts">
                    <div><dt>Environment</dt><dd>{{ runtime.environment || '—' }}</dd></div>
                    <div><dt>Started</dt><dd>{{ formatDate(runtime.startedAt) }}</dd></div>
                    <div><dt>Uptime</dt><dd>{{ formatUptime(runtime.uptimeSeconds) }}</dd></div>
                    <div><dt>Operating system</dt><dd>{{ runtime.platform || '—' }}</dd></div>
                    <div><dt>Architecture</dt><dd>{{ runtime.arch || '—' }}</dd></div>
                    <div><dt>Node version</dt><dd>{{ runtime.nodeVersion || '—' }}</dd></div>
                    <div><dt>Logical CPUs</dt><dd>{{ formatExactNumber(runtime.cpuCount) }}</dd></div>
                    <div>
                      <dt>Load averages · 1, 5, 15 min</dt>
                      <dd>{{ normalizeArray(runtime.loadAverage).map(value => formatNumber(value, 2)).join(' / ') || '—' }}</dd>
                    </div>
                  </dl>
                </section>
                <section class="tool-panel tool-stack">
                  <h2>Admin access</h2>
                  <dl class="facts">
                    <div><dt>Active sessions</dt><dd>{{ formatExactNumber(security.activeSessions) }}</dd></div>
                    <div><dt>Current session ends</dt><dd>{{ formatDate(security.currentSessionExpiresAt, true) }}</dd></div>
                    <div><dt>Failed attempts</dt><dd :class="{ warning: security.failedAttempts }">{{ formatExactNumber(security.failedAttempts) }}</dd></div>
                    <div><dt>Last failed attempt</dt><dd>{{ formatDate(security.lastFailedAt, true) }}</dd></div>
                    <div><dt>Rate limited</dt><dd>{{ formatExactNumber(security.rateLimitedAttempts) }}</dd></div>
                  </dl>
                  <p class="tool-hint">Closing the dashboard does not sign you out. Sign out before leaving a shared device.</p>
                </section>
              </div>
            </div>
          </div>
          <footer class="split tool-hint">
            <span>Refreshes every 30 seconds</span>
            <span v-if="security.currentSessionExpiresAt">Session ends {{ formatDate(security.currentSessionExpiresAt) }}</span>
          </footer>
        </template>

        <div v-else-if="isLoggingOut || isLoading" class="message">
          <RefreshCw class="spinning" aria-hidden="true" />
          <span class="loading-label">{{ isLoggingOut ? 'Signing out…' : 'Loading dashboard…' }}</span>
        </div>
        <section v-else-if="logoutFailed" class="message" role="alert">
          <TriangleAlert class="warning" :size="26" aria-hidden="true" />
          <h2>Could not confirm sign-out</h2>
          <p>Your admin session may still be active. Check your connection and try again.</p>
          <button type="button" class="tool-btn tool-btn--primary" @click="logout">Retry sign-out</button>
        </section>
        <section v-else-if="sessionExpired" class="message" role="alert">
          <ShieldCheck :size="26" aria-hidden="true" />
          <h2>Admin access required</h2>
          <p>Close this dashboard and sign in again from search.</p>
          <div class="tool-group">
            <button type="button" class="tool-btn tool-btn--primary" @click="close">Close dashboard</button>
            <button type="button" class="tool-btn" @click="refreshDashboard(true)">Check session</button>
          </div>
          <p v-if="adminError" class="warning">{{ adminError }}</p>
        </section>
        <section v-else class="message" role="alert">
          <TriangleAlert class="warning" :size="26" aria-hidden="true" />
          <h2>Could not load the dashboard</h2>
          <p>{{ adminError }}</p>
          <button type="button" class="tool-btn tool-btn--primary" @click="refreshDashboard(true)">Try again</button>
        </section>
      </div>
    </dialog>
  </Teleport>
</template>

<style scoped>
.admin-dialog {
  position: fixed;
  inset: 0;
  width: min(1190px, 100% - 48px);
  height: min(940px, 100dvh - 48px);
  max-width: none;
  max-height: none;
  margin: auto;
  padding: 0;
  border: 1px solid var(--color-fd-border);
  border-radius: 16px;
  overflow: clip;
  background: var(--color-fd-background);
  color: var(--color-fd-foreground);
  font-variant-numeric: tabular-nums;
  container: admin / inline-size;
}
.admin-dialog::backdrop { background: rgb(0 0 0 / .48); }
.workspace {
  --gutter: clamp(14px, 2.7cqi, 32px);
  display: flex;
  flex-direction: column;
  height: 100%;
}
.workspace :is(ul, dl, dd) { margin: 0; padding: 0; }
.workspace ul { list-style: none; }
.workspace strong { font-weight: 600; }
.workspace code {
  font: 13px/1.5 var(--vp-font-family-mono, monospace);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.workspace h2 { font-size: 17px; }
.workspace h3 { font-size: 15px; }
.workspace .success { color: var(--tool-success); }
.workspace :is(.warning, .warn) { color: var(--tool-warning); }
.workspace :is(.danger, .error) { color: var(--tool-danger); }
.split {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.topbar {
  display: grid;
  grid-template-columns: max-content 1fr max-content;
  align-items: center;
  gap: 10px 24px;
  padding: 16px var(--gutter);
  border-bottom: 1px solid var(--color-fd-border);
  background: var(--color-fd-card);
}
.topbar h1 {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 18px;
  font-weight: 600;
}
.topbar h1 svg { color: var(--color-fd-primary); }
.freshness { text-align: end; }
.actions { display: flex; gap: 8px; }
.close { width: 38px; padding-inline: 0; }
.tabs {
  display: flex;
  gap: 6px;
  padding: 0 var(--gutter);
  border-bottom: 1px solid var(--color-fd-border);
  background: var(--color-fd-card);
}
.tabs button {
  position: relative;
  display: flex;
  min-height: 48px;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 10px 14px;
  border: 0;
  background: transparent;
  color: var(--color-fd-muted-foreground);
  font-size: 14px;
  font-weight: 500;
  white-space: nowrap;
}
.tabs button:hover { color: var(--color-fd-foreground); }
.tabs button[aria-selected="true"] { color: var(--color-fd-primary); }
.tabs button[aria-selected="true"]::after {
  position: absolute;
  inset: auto 0 -1px;
  height: 2px;
  background: currentColor;
  content: '';
}
.tabs button:focus-visible,
#admin-panel:focus-visible { outline-offset: -3px; }

#admin-panel {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  scroll-padding: 16px;
}
.panel-body { padding: clamp(16px, 2.2cqi, 26px) var(--gutter); }
.workspace footer {
  padding: 12px var(--gutter);
  border-top: 1px solid var(--color-fd-border);
}
.message {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: safe center;
  gap: 12px;
  padding: var(--gutter);
  overflow-y: auto;
  color: var(--color-fd-muted-foreground);
  text-align: center;
}
.message .tool-group { justify-content: center; }
.loading-label { display: none; }
.alert {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  padding: 12px;
  border-radius: 8px;
  background: color-mix(in srgb, var(--tool-warning) 6%, var(--color-fd-card));
  color: var(--tool-warning);
}
.alert span { flex: 1 1 150px; }
.alert button { margin-inline-start: auto; }

.columns {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}
.wide-first { grid-template-columns: minmax(0, 1.6fr) minmax(300px, 1fr); }
.workspace .metrics {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 14px;
}
.workspace .overview-metrics {
  grid-template-columns: repeat(6, minmax(0, 1fr));
  padding: 20px;
}
.metrics > div + div {
  padding-inline-start: 16px;
  border-inline-start: 1px solid var(--color-fd-border);
}
.metrics dt,
.facts dt { color: var(--color-fd-muted-foreground); font-size: 13px; }
.workspace .metrics dd {
  margin-top: 3px;
  font-size: clamp(17px, 2.2cqi, 24px);
  font-weight: 600;
  letter-spacing: -.025em;
}
.resources,
.responses {
  display: grid;
  align-content: start;
  gap: 16px;
  font-size: 13px;
}
.resources .split { gap: 3px 8px; }
.resources .tool-hint { margin-inline-start: auto; font-size: 12px; }
.track {
  height: 6px;
  overflow: hidden;
  border-radius: 4px;
  background: var(--color-fd-muted);
}
.resources .track { margin-top: 6px; color: var(--color-fd-primary); }
.track i {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: currentColor;
}
.responses li {
  display: grid;
  grid-template-columns: 80px minmax(0, 1fr) 64px 60px;
  align-items: center;
  gap: 8px;
}
.responses li > :is(strong, .tool-hint) { text-align: end; }

.switch {
  display: inline-flex;
  gap: 2px;
  padding: 3px;
  border: 1px solid var(--color-fd-border);
  border-radius: 10px;
  background: var(--color-fd-muted);
}
.switch button {
  min-height: 32px;
  padding: 5px 12px;
  border: 1px solid transparent;
  border-radius: 7px;
  background: transparent;
  color: var(--color-fd-muted-foreground);
  font-size: 13px;
  font-weight: 500;
}
.switch button:hover { color: var(--color-fd-foreground); }
.switch button[aria-pressed="true"] {
  border-color: var(--color-fd-border);
  background: var(--color-fd-card);
  color: var(--color-fd-primary);
}

.facts > div {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 12px;
  align-items: baseline;
  padding: 10px 0;
}
.facts > div:first-child { padding-top: 0; }
.facts > div:last-child { padding-bottom: 0; }
.facts > div + div { border-top: 1px solid var(--color-fd-border); }
.facts dd { font-weight: 500; text-align: end; }

.feedback details + details { border-top: 1px solid var(--color-fd-border); }
.feedback summary {
  display: grid;
  grid-template-columns: 90px minmax(0, 1fr) minmax(110px, .7fr) auto 18px;
  gap: 8px;
  align-items: center;
  padding-block: 14px;
  font-size: 13px;
  list-style: none;
  cursor: pointer;
}
.feedback summary::-webkit-details-marker { display: none; }
.feedback summary:hover,
.feedback details[open] summary svg { color: var(--color-fd-primary); }
.feedback details[open] summary svg { transform: rotate(180deg); }
.context {
  padding: 16px;
  border-radius: 8px;
  margin-bottom: 12px;
  background: var(--color-fd-muted);
}
.context ol {
  margin-top: 6px;
  padding-inline-start: 20px;
  list-style: decimal;
}

.log-filters {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(160px, .32fr);
  gap: 10px;
}
.search { position: relative; }
.search input { padding-inline-start: 38px; }
.search svg {
  position: absolute;
  inset-inline-start: 12px;
  top: 50%;
  color: var(--color-fd-muted-foreground);
  transform: translateY(-50%);
  pointer-events: none;
}
.log-lines li {
  display: grid;
  grid-template-columns: 168px 45px minmax(0, 1fr);
  gap: 12px;
  align-items: baseline;
  padding: 11px 0;
  border-top: 1px solid var(--color-fd-border);
  font-size: 13px;
}
.log-lines span { font-weight: 600; }
.log-lines .debug { color: var(--color-fd-muted-foreground); }
.log-lines .info { color: var(--color-fd-primary); }

@container admin (max-width: 930px) {
  .tabs { gap: 0; justify-content: space-between; }
  .tabs button { padding-inline: 8px; }
  .workspace .overview-metrics { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .overview-metrics > div:nth-child(4) { border: 0; padding-inline-start: 0; }
  .columns { grid-template-columns: minmax(0, 1fr); }
}
@container admin (max-width: 770px) {
  .topbar { gap: 6px 12px; }
  .actions { gap: 4px; }
  .actions .tool-btn { padding-inline: 10px; }
  .refresh span { display: none; }
  .tabs button { font-size: 13px; padding-inline: 6px; gap: 5px; }
  .feedback summary {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) auto;
    gap: 4px 12px;
  }
  .feedback summary strong { grid-area: 1 / 1 / 2 / 3; }
  .feedback summary time { grid-column: 1 / 3; }
  .feedback summary svg { grid-area: 1 / 3 / 4 / 4; }
}
@container admin (max-width: 640px) {
  .topbar {
    grid-template-columns: 1fr auto;
    gap: 3px 6px;
    padding-block: 10px;
  }
  .topbar h1 { font-size: 16px; }
  .freshness { grid-area: 2 / 1 / 3 / 3; text-align: start; font-size: 12px; }
  .actions { grid-area: 1 / 2; }
  .sign-out span { display: none; }
  .tabs {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 5px;
    padding-block: 8px;
  }
  .tabs button { min-height: 38px; border-radius: 7px; padding: 6px 4px; }
  .tabs button[aria-selected="true"] { background: var(--color-fd-accent); }
  .tabs button[aria-selected="true"]::after { display: none; }
  .workspace .metrics { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .workspace .metrics > div:nth-child(n) { padding: 0; border: 0; }
  .workspace .overview-metrics { padding: 16px; }
  .resources li .tool-hint { margin: 0; }
  .log-lines li {
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 6px;
  }
  .log-lines code { grid-column: 1 / -1; }
  .workspace footer { padding-block: 8px; font-size: 12px; }
  .workspace footer span:first-child { display: none; }
}
@container admin (max-width: 440px) {
  .tabs button svg { display: none; }
  .actions .tool-btn { min-height: 38px; padding-inline: 9px; }
  .resources li .tool-hint { order: 2; width: 100%; }
  .responses li { grid-template-columns: 74px minmax(0, 1fr) 58px 48px; gap: 5px; }
  .log-filters { grid-template-columns: minmax(0, 1fr); }
  .context { padding: 10px; }
  .context .facts > div { grid-template-columns: 1fr; gap: 3px; }
  .context dd { text-align: start; }
  .switch button { padding-inline: 9px; }
}
@container admin (max-width: 350px) {
  .topbar h1 svg { display: none; }
  .tabs button { font-size: 12px; }
  .responses li { grid-template-columns: minmax(0, 1fr) auto auto; }
  .responses .track { grid-area: 2 / 1 / 3 / -1; }
}
@media (max-width: 780px), (max-height: 590px) {
  .admin-dialog {
    width: 100%;
    height: 100dvh;
    border: 0;
    border-radius: 0;
    padding-top: env(safe-area-inset-top);
    padding-bottom: env(safe-area-inset-bottom);
  }
}
@media (pointer: coarse) and (min-width: 360px) {
  .actions .tool-btn { min-width: 44px; min-height: 44px; }
  .tabs button { min-height: 44px; }
  .switch button { min-height: 38px; }
}
@media (max-height: 520px) {
  .loading-label { display: block; }
  .admin-dialog .freshness, .workspace footer { display: none; }
  .admin-dialog .tabs { gap: 0; padding-block: 0; }
  .tabs button { min-height: 32px; }
  .topbar { padding-block: 6px; }
}
@media (prefers-reduced-motion: no-preference) {
  .spinning { animation: admin-spin 1.2s linear infinite; }
  @keyframes admin-spin { to { transform: rotate(360deg); } }
}
</style>
