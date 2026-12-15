<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { withBase } from 'vitepress'
import {
  AlertCircle, ArrowUpRight, CheckCircle2, ChevronDown, CircleHelp,
  CircleX, Info, ListFilter, RefreshCw, Search, SearchX, TriangleAlert
} from '@lucide/vue'

type ServiceState = 'operational' | 'degraded' | 'outage' | 'unknown'

interface StatusHistory {
  status: ServiceState
  latencyMs: number | null
  checkedAt: string | null
}

interface UptimeWindows {
  h1: number | null
  h12: number | null
  h24: number | null
  d7: number | null
  d30: number | null
}

interface StatusService {
  id: string
  name: string
  group: string
  groupOrder: number
  kind: 'community'
  url: string | null
  hostname: string | null
  status: ServiceState
  latencyMs: number | null
  checkedAt: string | null
  history: StatusHistory[]
  uptimePercent?: number | null
  uptimeWindows?: UptimeWindows | null
  lastStateChangeAt?: string | null
  upSince?: string | null
  downSince?: string | null
  httpStatus?: number | null
  checkDurationMs?: number | null
  attemptCount?: number | null
  statusDetail?: string | null
}

interface StatusSummary {
  total: number
  operational: number
  degraded: number
  outages: number
  unknown: number
}

interface StatusPayload {
  provider: StatusProvider
  updatedAt: string
  partial: boolean
  notices: string[]
  summary: StatusSummary
  services: StatusService[]
  source: {
    label: string
    url: string
  }
}

type StatusProvider = 'ibbylabs' | 'stremio-status'

const STATUS_PROVIDER_STORAGE_KEY = 'nuvio-status-provider'
const statusProviders = [
  { id: 'ibbylabs', label: 'Ibby Labs', url: 'https://uptime.ibbylabs.dev/' },
  { id: 'stremio-status', label: 'Stremio Status', url: 'https://status.stremio-status.com/' }
] as const

const uptimeWindowOptions: { key: keyof UptimeWindows; shortLabel: string; label: string }[] = [
  { key: 'h1', shortLabel: '1h', label: 'Past hour' },
  { key: 'h12', shortLabel: '12h', label: 'Past 12 hours' },
  { key: 'h24', shortLabel: '24h', label: 'Past 24 hours' },
  { key: 'd7', shortLabel: '7d', label: 'Past 7 days' },
  { key: 'd30', shortLabel: '30d', label: 'Past 30 days' }
]

interface ServiceGroup {
  name: string
  order: number
  services: StatusService[]
}

const statusData = ref<StatusPayload | null>(null)
const isLoading = ref(true)
const isRefreshing = ref(false)
const errorMessage = ref('')
const searchQuery = ref('')
const selectedGroup = ref('all')
const issuesOnly = ref(false)
const lastLoadedAt = ref(0)
const selectedProvider = ref<StatusProvider>('ibbylabs')
const expandedServices = ref<Set<string>>(new Set())
const monitor = computed(() => statusProviders.find(provider => provider.id === selectedProvider.value)!)

let refreshTimer: ReturnType<typeof setInterval> | undefined
let requestController: AbortController | undefined

const communityServices = computed(() =>
  statusData.value?.services.filter((service) => service.kind === 'community') || []
)

const showsUptimeMetrics = computed(() => statusData.value?.provider === 'ibbylabs')

const groupOptions = computed(() => {
  const groups = new Map<string, { order: number; count: number }>()
  for (const service of communityServices.value) {
    const existing = groups.get(service.group)
    groups.set(service.group, {
      order: Math.min(existing?.order ?? service.groupOrder, service.groupOrder),
      count: (existing?.count ?? 0) + 1
    })
  }

  return [...groups.entries()]
    .sort((a, b) => a[1].order - b[1].order)
    .map(([name, details]) => ({ name, ...details }))
})

const visibleGroups = computed<ServiceGroup[]>(() => {
  const query = searchQuery.value.trim().toLocaleLowerCase()
  const groups = new Map<string, ServiceGroup>()

  for (const service of communityServices.value) {
    if (selectedGroup.value !== 'all' && service.group !== selectedGroup.value) continue
    if (issuesOnly.value && service.status === 'operational') continue
    if (query && !`${service.name} ${service.hostname || ''} ${service.group}`.toLocaleLowerCase().includes(query)) {
      continue
    }

    const group = groups.get(service.group) || {
      name: service.group,
      order: service.groupOrder,
      services: []
    }
    group.services.push(service)
    groups.set(service.group, group)
  }

  return [...groups.values()]
    .sort((a, b) => a.order - b.order)
    .map((group) => ({
      ...group,
      services: group.services.sort((a, b) => a.name.localeCompare(b.name))
    }))
})

const visibleServiceCount = computed(() =>
  visibleGroups.value.reduce((total, group) => total + group.services.length, 0)
)

const states = {
  operational: { label: 'Operational', icon: CheckCircle2 },
  degraded: { label: 'Degraded', icon: TriangleAlert },
  outage: { label: 'Outage', icon: CircleX },
  unknown: { label: 'Unknown', icon: CircleHelp }
} as const

const summaryRows = computed(() => {
  const summary = statusData.value?.summary
  if (!summary) return []
  return (Object.keys(states) as ServiceState[]).map((state) => ({
    ...states[state],
    state,
    count: summary[state === 'outage' ? 'outages' : state]
  }))
})

const hasFilters = computed(() =>
  !!searchQuery.value.trim() || selectedGroup.value !== 'all' || issuesOnly.value
)

async function loadStatus(manual = false) {
  requestController?.abort()
  const controller = new AbortController()
  requestController = controller
  isRefreshing.value = manual
  isLoading.value = !statusData.value
  if (isLoading.value) errorMessage.value = ''
  const timeout = setTimeout(() => controller.abort(), 20_000)

  try {
    const provider = selectedProvider.value
    const response = await fetch(`${withBase('/api/status')}?provider=${encodeURIComponent(provider)}`, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
      cache: 'no-store'
    })
    if (!response.ok) throw new Error(`Status request failed with HTTP ${response.status}`)
    const payload = await response.json() as StatusPayload
    if (requestController !== controller) return
    if (payload?.provider !== provider || !Array.isArray(payload.services) || !payload.summary) {
      throw new Error('Invalid status response')
    }
    statusData.value = payload
    errorMessage.value = ''
    lastLoadedAt.value = Date.now()
    if (selectedGroup.value !== 'all' && !groupOptions.value.some(group => group.name === selectedGroup.value)) {
      selectedGroup.value = 'all'
    }
  } catch {
    if (requestController === controller) {
      errorMessage.value = statusData.value
        ? 'Could not refresh the checks. The last report is still shown.'
        : 'No report is available. Try again or switch to the other monitor.'
    }
  } finally {
    clearTimeout(timeout)
    // Switching monitors can cancel the first request before its response arrives.
    if (requestController === controller) {
      requestController = undefined
      isLoading.value = false
      isRefreshing.value = false
    }
  }
}

function selectProvider(provider: StatusProvider) {
  if (provider === selectedProvider.value) return
  selectedProvider.value = provider
  try {
    localStorage.setItem(STATUS_PROVIDER_STORAGE_KEY, provider)
  } catch {
    // The preference is optional when browser storage is disabled.
  }
  statusData.value = null
  selectedGroup.value = 'all'
  expandedServices.value.clear()
  loadStatus()
}

function refreshIfVisible() {
  if (!requestController && document.visibilityState === 'visible') loadStatus()
}

function handleVisibilityChange() {
  if (Date.now() - lastLoadedAt.value > 60_000) refreshIfVisible()
}

function clearFilters() {
  searchQuery.value = ''
  selectedGroup.value = 'all'
  issuesOnly.value = false
}

function formatLatency(latencyMs: number | null) {
  if (latencyMs == null) return '—'
  if (latencyMs >= 1_000) return `${(latencyMs / 1_000).toFixed(1)} s`
  return `${latencyMs} ms`
}

function formatPercent(value: number | null | undefined) {
  if (value == null) return '—'
  const precision = Number.isInteger(value) ? 0 : value >= 99 ? 2 : 1
  const formatted = value.toFixed(precision)
  return `${precision ? formatted.replace(/0+$/, '').replace(/\.$/, '') : formatted}%`
}

const time: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit', second: '2-digit' }
const dayAndTime: Intl.DateTimeFormatOptions = { ...time, month: 'short', day: 'numeric' }
const checkTime = new Intl.DateTimeFormat(undefined, time)
const checkDate = new Intl.DateTimeFormat(undefined, dayAndTime)
const checkDateWithYear = new Intl.DateTimeFormat(undefined, { ...dayAndTime, year: 'numeric' })

function formatCheckedAt(value: string | null, full = false) {
  if (!value) return 'Not checked yet'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Not checked yet'
  if (!full) return checkTime.format(date)
  return (date.getFullYear() === new Date().getFullYear() ? checkDate : checkDateWithYear).format(date)
}

// Both the source and service URLs are supplied by independent monitors.
function publicUrl(value: string | null | undefined) {
  if (!value) return undefined
  try {
    const url = new URL(value)
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return undefined
    return url.href
  } catch {
    return undefined
  }
}

function uptimeState(value: number | null): ServiceState {
  if (value == null) return 'unknown'
  if (value >= 99.5) return 'operational'
  if (value >= 95) return 'degraded'
  return 'outage'
}

function activityBars(service: StatusService) {
  const windows = service.uptimeWindows
  if (windows) {
    return uptimeWindowOptions.map(({ key, label }) => {
      const value = windows[key]
      return {
        key,
        status: uptimeState(value),
        height: value == null ? 7 : Math.round(7 + (value / 100) * 15),
        title: `${label}: ${formatPercent(value)} uptime`
      }
    })
  }
  return (service.history || []).slice(-12).map((check, index) => ({
    key: `${check.checkedAt || 'check'}-${index}`,
    status: check.status,
    height: 22,
    title: `${states[check.status].label} · ${formatLatency(check.latencyMs)} · ${formatCheckedAt(check.checkedAt)}`
  }))
}

function toggleService(id: string) {
  if (expandedServices.value.has(id)) expandedServices.value.delete(id)
  else expandedServices.value.add(id)
}

function detailItems(service: StatusService) {
  const items: { label: string; value: string }[] = []
  if (service.uptimePercent != null) {
    items.push({ label: 'Overall uptime', value: formatPercent(service.uptimePercent) })
  }
  if (service.httpStatus != null) {
    items.push({ label: 'Last response', value: `HTTP ${service.httpStatus}` })
  }
  if (service.checkDurationMs != null) {
    items.push({ label: 'Full check', value: formatLatency(service.checkDurationMs) })
  }
  if (service.attemptCount != null) {
    items.push({ label: 'Attempts', value: String(service.attemptCount) })
  }
  items.push({ label: 'Last checked', value: formatCheckedAt(service.checkedAt, true) })
  if (service.status === 'outage' && service.downSince) {
    items.push({ label: 'Down since', value: formatCheckedAt(service.downSince, true) })
  } else if (service.upSince) {
    items.push({ label: 'Up since', value: formatCheckedAt(service.upSince, true) })
  }
  if (service.lastStateChangeAt) {
    items.push({ label: 'State changed', value: formatCheckedAt(service.lastStateChangeAt, true) })
  }
  return items
}

function groupAvailableCount(group: ServiceGroup) {
  return group.services.filter((service) =>
    service.status === 'operational' || service.status === 'degraded'
  ).length
}

onMounted(() => {
  try {
    const savedProvider = localStorage.getItem(STATUS_PROVIDER_STORAGE_KEY)
    if (savedProvider === 'ibbylabs' || savedProvider === 'stremio-status') {
      selectedProvider.value = savedProvider
    }
  } catch {
    // Continue with the default monitor in storage-restricted browsers.
  }
  loadStatus()
  refreshTimer = setInterval(refreshIfVisible, 60_000)
  document.addEventListener('visibilitychange', handleVisibilityChange)
})

onUnmounted(() => {
  if (refreshTimer) clearInterval(refreshTimer)
  requestController?.abort()
  requestController = undefined
  document.removeEventListener('visibilitychange', handleVisibilityChange)
})
</script>

<template>
  <section class="wiki-tool not-prose status-page tool-stack" aria-labelledby="status-title">
    <header class="status-heading split">
      <div>
        <h1 id="status-title">Service status</h1>
        <p class="tool-muted">Availability and response times for Nuvio and community services.</p>
      </div>
      <button
        type="button"
        class="tool-btn refresh"
        aria-label="Refresh status"
        :aria-busy="isRefreshing"
        :disabled="isLoading || isRefreshing"
        @click="loadStatus(true)"
      >
        <RefreshCw :class="{ spinning: isRefreshing }" aria-hidden="true" />
        <span>{{ isRefreshing ? 'Refreshing' : 'Refresh' }}</span>
      </button>
    </header>

    <div class="tool-panel tool-stack overview">
      <div class="split">
        <div class="monitor" role="group" aria-label="Status data provider">
          <button
            v-for="provider in statusProviders"
            :key="provider.id"
            type="button"
            :aria-pressed="selectedProvider === provider.id"
            @click="selectProvider(provider.id)"
          >
            {{ provider.label }}
          </button>
        </div>
        <p v-if="statusData" class="tool-hint">
          Updated <time :datetime="statusData.updatedAt">{{ formatCheckedAt(statusData.updatedAt, true) }}</time>
        </p>
      </div>

      <div v-if="isLoading" class="tool-group tool-muted" role="status">
        <RefreshCw class="spinning" :size="16" aria-hidden="true" />
        Loading service checks…
      </div>
      <template v-if="statusData">
        <div class="summary" role="status">
          <div class="split">
            <p>
              <strong>{{ statusData.summary.operational }}</strong>
              of {{ statusData.summary.total }} services operational
            </p>
            <span class="tool-hint update-note">Refreshes every minute</span>
          </div>
          <div class="distribution" aria-hidden="true">
            <span
              v-for="entry in summaryRows.filter(row => row.count)"
              :key="entry.state"
              :class="entry.state"
              :style="{ flexGrow: entry.count }"
            ></span>
          </div>
          <ul class="summary-key">
            <li v-for="entry in summaryRows" :key="entry.state">
              <component :is="entry.icon" :size="16" :class="entry.state" aria-hidden="true" />
              {{ entry.label }} <b>{{ entry.count }}</b>
            </li>
          </ul>
        </div>
        <div v-if="statusData.partial || statusData.notices?.length" class="notice degraded" role="status">
          <TriangleAlert :size="18" aria-hidden="true" />
          <p>{{ statusData.notices?.join(' ') || 'Some service checks are unavailable.' }}</p>
        </div>
      </template>
      <div v-if="errorMessage" class="notice outage" role="alert">
        <AlertCircle :size="18" aria-hidden="true" />
        <p>{{ errorMessage }}</p>
        <button type="button" class="tool-btn tool-btn--sm" :disabled="isRefreshing" @click="loadStatus(true)">
          Try again
        </button>
      </div>
    </div>

    <template v-if="statusData">
      <div class="filters" role="search" aria-label="Filter services">
        <div class="search">
          <Search :size="17" aria-hidden="true" />
          <input
            v-model="searchQuery"
            class="tool-input"
            type="search"
            aria-label="Search services"
            placeholder="Search services or hosts"
          />
        </div>
        <select v-model="selectedGroup" class="tool-input" aria-label="Service category">
          <option value="all">All categories ({{ communityServices.length }})</option>
          <option v-for="group in groupOptions" :key="group.name" :value="group.name">
            {{ group.name }} ({{ group.count }})
          </option>
        </select>
        <button class="tool-btn toggle" type="button" :aria-pressed="issuesOnly" @click="issuesOnly = !issuesOnly">
          <ListFilter aria-hidden="true" />
          Issues only
        </button>
      </div>
      <div v-if="hasFilters && visibleServiceCount" class="split">
        <span class="tool-hint" role="status">
          Showing {{ visibleServiceCount }} of {{ communityServices.length }} services
        </span>
        <button type="button" class="tool-btn tool-btn--quiet tool-btn--sm" @click="clearFilters">
          Clear filters
        </button>
      </div>

      <section v-for="group in visibleGroups" :key="group.name" class="service-section">
        <div class="group-heading split">
          <h2>{{ group.name }}</h2>
          <span class="tool-hint">{{ groupAvailableCount(group) }} of {{ group.services.length }} available</span>
        </div>
        <div class="tool-panel service-list" :class="{ 'has-uptime': showsUptimeMetrics }">
          <div class="service-grid column-headings tool-hint" aria-hidden="true">
            <span>Service</span>
            <span class="checks">{{ showsUptimeMetrics ? 'Uptime ranges' : 'Recent checks' }}</span>
            <span v-if="showsUptimeMetrics">24h uptime</span>
            <span>Latency</span>
            <span>Status</span>
          </div>
          <article v-for="service in group.services" :key="service.id" class="service">
            <div class="service-grid entry">
              <div class="identity">
                <h3>
                  <a
                    v-if="publicUrl(service.url)"
                    :href="publicUrl(service.url)"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="service-link"
                  >
                    {{ service.name }} <ArrowUpRight :size="14" aria-hidden="true" />
                  </a>
                  <template v-else>{{ service.name }}</template>
                </h3>
                <span v-if="service.hostname" class="tool-hint">{{ service.hostname }}</span>
              </div>

              <span class="checks bars" aria-hidden="true">
                <i
                  v-for="bar in activityBars(service)"
                  :key="bar.key"
                  :class="bar.status"
                  :style="{ height: `${bar.height}px` }"
                  :title="bar.title"
                ></i>
              </span>

              <span v-if="showsUptimeMetrics" class="measure uptime">
                <span class="tool-hint">24h uptime</span>
                {{ formatPercent(service.uptimeWindows?.h24) }}
              </span>
              <span class="measure latency">
                <span class="tool-hint">Latency</span>
                {{ formatLatency(service.latencyMs) }}
              </span>
              <span class="health" :class="service.status">
                <component :is="states[service.status].icon" :size="16" aria-hidden="true" />
                {{ states[service.status].label }}
              </span>
              <button
                class="expand"
                type="button"
                :aria-expanded="expandedServices.has(service.id)"
                :aria-label="`${expandedServices.has(service.id) ? 'Hide' : 'Show'} details for ${service.name}`"
                @click="toggleService(service.id)"
              >
                <ChevronDown :size="17" aria-hidden="true" />
              </button>
            </div>

            <div v-if="expandedServices.has(service.id)" class="service-details tool-stack">
              <div v-if="service.statusDetail" class="notice" :class="service.status">
                <Info :size="17" aria-hidden="true" />
                <p>{{ service.statusDetail }}</p>
              </div>
              <dl v-if="service.uptimeWindows" class="facts windows">
                <div v-for="window in uptimeWindowOptions" :key="window.key">
                  <dt class="tool-hint">{{ window.shortLabel }} uptime</dt>
                  <dd>{{ formatPercent(service.uptimeWindows[window.key]) }}</dd>
                </div>
              </dl>
              <dl class="facts">
                <div v-for="item in detailItems(service)" :key="item.label">
                  <dt class="tool-hint">{{ item.label }}</dt>
                  <dd>{{ item.value }}</dd>
                </div>
              </dl>
              <div v-if="service.history?.length" class="history">
                <h4>Recent checks</h4>
                <ul>
                  <li v-for="(check, index) in service.history.slice(-12).reverse()" :key="index">
                    <time :datetime="check.checkedAt || undefined">{{ formatCheckedAt(check.checkedAt) }}</time>
                    <span :class="check.status">{{ states[check.status].label }}</span>
                    <span>{{ formatLatency(check.latencyMs) }}</span>
                  </li>
                </ul>
              </div>
            </div>
          </article>
        </div>
      </section>

      <div v-if="!visibleGroups.length" class="tool-panel empty" role="status">
        <SearchX :size="22" aria-hidden="true" />
        <p>{{ hasFilters ? 'No services match these filters.' : 'No service checks are available.' }}</p>
        <button v-if="hasFilters" type="button" class="tool-btn" @click="clearFilters">Clear filters</button>
      </div>
    </template>
    <footer v-if="statusData || errorMessage" class="source tool-hint">
      <Info :size="16" aria-hidden="true" />
      <p>
        <template v-if="statusData">
          Community checks come from an independent monitor. A failed check doesn’t mean the service is down everywhere.
        </template>
        <a :href="publicUrl(statusData?.source?.url) || monitor.url" target="_blank" rel="noopener noreferrer">
          View {{ monitor.label }} directly
        </a>
      </p>
    </footer>
  </section>
</template>

<style scoped>
.status-page {
  --edge: clamp(14px, 2.25cqi, 22px);
  container: status / inline-size;
  font-variant-numeric: tabular-nums;
}

.split {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 16px;
}

.status-heading { margin-bottom: 6px; }
.status-heading p { margin-top: 5px; }
.refresh { min-width: 116px; }

.monitor {
  display: inline-flex;
  gap: 3px;
  padding: 3px;
  border: 1px solid var(--color-fd-border);
  border-radius: 10px;
  background: var(--color-fd-muted);
}

.monitor button {
  min-height: 32px;
  padding: 5px 12px;
  border: 1px solid transparent;
  border-radius: 7px;
  background: transparent;
  color: var(--color-fd-muted-foreground);
  font-size: 13px;
  font-weight: 500;
}

.monitor button:hover { color: var(--color-fd-foreground); }
.monitor button[aria-pressed="true"] {
  border-color: var(--color-fd-border);
  background: var(--color-fd-card);
  color: var(--color-fd-primary);
}

.operational { color: var(--tool-success); }
.degraded { color: var(--tool-warning); }
.outage { color: var(--tool-danger); }
.unknown { color: var(--color-fd-muted-foreground); }

.summary {
  display: grid;
  gap: 12px;
  padding-top: 14px;
  border-top: 1px solid var(--color-fd-border);
}
.summary p { font-size: 16px; }
.summary strong { font-weight: 650; }
.distribution {
  display: flex;
  gap: 3px;
  height: 7px;
  border-radius: 4px;
  overflow: hidden;
}
.distribution span { min-width: 3px; background: currentColor; }
.summary-key,
.history ul {
  margin: 0;
  padding: 0;
  list-style: none;
}
.summary-key {
  display: flex;
  flex-wrap: wrap;
  gap: 10px 24px;
  font-size: 13px;
}
.summary-key li,
.health {
  display: flex;
  align-items: center;
  gap: 6px;
}
.summary-key li { color: var(--color-fd-muted-foreground); }
.summary-key b { color: var(--color-fd-foreground); font-weight: 600; }
.notice,
.source {
  display: flex;
  align-items: flex-start;
  gap: 10px;
}
.notice {
  padding: 12px;
  border-radius: 8px;
  background: color-mix(in srgb, currentColor 5%, var(--color-fd-card));
}
.notice > svg,
.source > svg,
.summary-key svg,
.health svg {
  flex: none;
}
.notice > svg,
.source > svg { margin-top: 2px; }
.notice button { flex-shrink: 0; margin-left: auto; }
.source { margin-block: 4px 16px; }

.filters {
  display: grid;
  grid-template-columns: minmax(0, 1fr) clamp(176px, 32%, 265px) max-content;
  gap: 10px;
}
.search { position: relative; }
.search input { padding-inline-start: 38px; }
.search svg {
  position: absolute;
  inset-inline-start: 13px;
  top: 50%;
  color: var(--color-fd-muted-foreground);
  transform: translateY(-50%);
  pointer-events: none;
}
.toggle[aria-pressed="true"] {
  border-color: color-mix(in srgb, var(--color-fd-primary) 45%, transparent);
  background: var(--color-fd-accent);
  color: var(--color-fd-primary);
}

.service-section { margin-top: 5px; }
.group-heading { margin-bottom: 10px; }
.group-heading h2 { font-size: 17px; }
.service-list { padding: 0; }
.service-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 118px 90px 112px 34px;
  align-items: center;
  gap: 12px;
  padding-inline: var(--edge);
}
.has-uptime .service-grid {
  grid-template-columns: minmax(0, 1fr) 118px 92px 90px 112px 34px;
}
.column-headings {
  padding-block: 9px;
  border-bottom: 1px solid var(--color-fd-border);
  border-radius: 11px 11px 0 0;
  background: color-mix(in srgb, var(--color-fd-muted) 65%, var(--color-fd-card));
}
.service + .service { border-top: 1px solid var(--color-fd-border); }
.entry {
  position: relative;
  min-height: 68px;
  padding-block: 12px;
}
.entry:has(.expand:hover) {
  background: color-mix(in srgb, var(--color-fd-secondary) 50%, transparent);
}
.identity { min-width: 0; }
.identity h3 {
  font-size: 14px;
  letter-spacing: normal;
}
.service-link {
  position: relative;
  z-index: 1;
  color: inherit;
  text-decoration: none;
}
.service-link svg {
  display: inline;
  vertical-align: -2px;
  color: var(--color-fd-muted-foreground);
}
.service-link:hover,
.service-link:hover svg { color: var(--color-fd-primary); }
.bars {
  display: flex;
  align-items: flex-end;
  gap: 3px;
  min-height: 22px;
}
.bars i {
  position: relative;
  z-index: 1;
  flex: 1;
  max-width: 12px;
  border-radius: 2px;
  background: currentColor;
  opacity: .8;
}
.measure {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 5px;
  font-weight: 500;
}
.measure .tool-hint {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
}
.health { font-size: 13px; font-weight: 500; }
.expand {
  display: grid;
  place-items: center;
  height: 34px;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: var(--color-fd-muted-foreground);
}
.expand::after {
  position: absolute;
  inset: 0;
  content: '';
}
.expand:hover,
.expand[aria-expanded="true"] {
  background: var(--color-fd-accent);
  color: var(--color-fd-primary);
}
.expand[aria-expanded="true"] svg { transform: rotate(180deg); }
.service-details {
  margin-inline: var(--edge);
  padding-block: 16px;
  border-top: 1px dashed var(--color-fd-border);
}
.facts {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(150px, 100%), 1fr));
  gap: 12px;
  margin: 0;
}
.windows { grid-template-columns: repeat(5, minmax(0, 1fr)); }
.facts dd { margin: 2px 0 0; font-weight: 500; }
.history ul {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(280px, 100%), 1fr));
  gap: 0 32px;
  margin-top: 8px;
}
.history li {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 6px;
  padding-block: 8px;
  border-top: 1px solid var(--color-fd-border);
  font-size: 13px;
}
.empty {
  display: grid;
  justify-items: center;
  gap: 12px;
  text-align: center;
}
.empty svg { color: var(--color-fd-muted-foreground); }

@container status (max-width: 775px) {
  .service-grid {
    grid-template-columns: minmax(0, 1fr) 98px 78px 104px 34px;
    gap: 10px;
  }
  .has-uptime .service-grid {
    grid-template-columns: minmax(0, 1fr) 98px 78px 78px 104px 34px;
  }
}

@container status (max-width: 670px) {
  .has-uptime .checks { display: none; }
  .has-uptime .service-grid {
    grid-template-columns: minmax(0, 1fr) 78px 78px 104px 34px;
  }
}

@container status (max-width: 595px) {
  .status-heading {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    gap: 4px 8px;
  }
  .status-heading > div { display: contents; }
  .status-heading p { grid-column: 1 / -1; }
  .refresh { grid-area: 1 / 2; min-width: 0; }
  .summary-key { display: grid; grid-template-columns: 1fr 1fr; gap: 9px 16px; }
  .checks { display: none; }
  .summary p { font-size: 15px; }
  .filters { grid-template-columns: minmax(0, 1fr) max-content; }
  .search { grid-column: 1 / -1; }
  .notice { flex-wrap: wrap; }
  .notice p { flex: 1 1 165px; }
  .column-headings { display: none; }
  .service-grid.entry {
    grid-template-columns: minmax(0, 1fr) auto 34px;
    grid-template-areas:
      "name name expand"
      "latency health health";
    gap: 10px;
  }
  .has-uptime .service-grid.entry {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) auto 34px;
    grid-template-areas:
      "name name name expand"
      "uptime latency health health";
  }
  .identity { grid-area: name; }
  .latency { grid-area: latency; }
  .uptime { grid-area: uptime; }
  .health { grid-area: health; justify-self: end; }
  .expand { grid-area: expand; }
  .measure { font-size: 13px; }
  .measure .tool-hint {
    position: static;
    width: auto;
    height: auto;
    overflow: visible;
    clip-path: none;
    font-weight: 400;
  }
  .windows { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .facts:not(.windows) { grid-template-columns: 1fr 1fr; }
}

@container status (max-width: 470px) {
  .update-note { display: none; }
}

@container status (max-width: 405px) {
  .service-grid.entry,
  .has-uptime .service-grid.entry {
    grid-template-columns: minmax(0, 1fr) auto 34px;
    grid-template-areas:
      "name name expand"
      "health health health"
      "latency latency latency";
    gap: 8px;
  }
  .has-uptime .service-grid.entry {
    grid-template-areas:
      "name name expand"
      "health health health"
      "uptime latency latency";
  }
  .health { justify-self: start; }
  .measure { gap: 5px; }
  .windows { grid-template-columns: 1fr 1fr; }
  .summary-key { gap: 9px; }
  .summary-key li { gap: 4px; }
  .monitor { width: 100%; }
  .monitor button { flex: 1 1 auto; padding: 4px; }
  .group-heading { gap: 3px 8px; }
}

@container status (max-width: 325px) {
  .refresh { width: 40px; padding-inline: 8px; }
  .refresh span { display: none; }
  .status-heading h1 { font-size: 23px; }
  .summary-key { grid-template-columns: 1.12fr 1fr; gap: 8px; font-size: 12px; }
  .summary-key li { gap: 3px; }
  .summary-key svg { width: 14px; height: 14px; }
  .toggle { padding-inline: 9px; }
  .toggle svg { display: none; }
  .has-uptime .service-grid.entry {
    grid-template-areas:
      "name name expand"
      "health health health"
      "uptime uptime uptime"
      "latency latency latency";
  }
}

@media (pointer: coarse) {
  .monitor button { min-height: 38px; }
  .refresh { min-width: 44px; }
}

@media (prefers-reduced-motion: no-preference) {
  .spinning { animation: status-spin 1.2s linear infinite; }
  @keyframes status-spin { to { transform: rotate(360deg); } }
}
</style>
