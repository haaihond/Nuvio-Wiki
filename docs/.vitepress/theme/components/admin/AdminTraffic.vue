<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  ArrowUpRight, CheckCheck, ChevronRight, FolderKey, Gauge, MessageSquareText,
  ScrollText, Server, Sparkles, TriangleAlert
} from '@lucide/vue'
import AdminRecords, { type RecordCell } from './AdminRecords.vue'
import TrafficPlot from './TrafficPlot.vue'
import CapacityBars from './CapacityBars.vue'
import { clientCount, priorities, recent, totals } from './insights'
import { formatDate, formatDuration, formatExactNumber as number, formatNumber, formatPercent, formatUptime, responseTone } from './format'
import type { AdminOverview, Destination, TrafficWindow } from './report'

const props = defineProps<{ report: AdminOverview, range: TrafficWindow, summary: boolean, errorsOnly?: boolean }>()
const emit = defineEmits<{ go: [destination: Destination] }>()
const traffic = computed(() => props.report.traffic || {})
const actions = computed(() => priorities(props.report))
const showAll = ref(false)
const icons = { logs: ScrollText, feedback: MessageSquareText, system: Server, keys: FolderKey, knowledge: Sparkles, traffic: TriangleAlert, overview: Gauge }
const period = computed(() => totals(recent(traffic.value, props.range)))
const unit = computed(() => props.range === '1h' || props.range === '2h' ? 'minute' : 'hour')
const routeErrors = ref(props.errorsOnly ?? false)
const requestStatus = ref(props.errorsOnly ? '5xx' : 'all')
const routes = computed(() => [...(traffic.value.endpoints || [])].sort((a, b) => (b.requests || 0) - (a.requests || 0)))
const top = computed<RecordCell[][]>(() => {
  const max = routes.value[0]?.requests ?? 0
  return routes.value.slice(0, 5).map(route => [
    { value: route.path || 'Unknown route', mono: true },
    { value: number(route.requests), bar: max ? 100 * (route.requests || 0) / max : undefined },
    { value: number(route.errors), tone: route.errors ? 'warning' : 'muted' },
    { value: formatDuration(route.p95LatencyMs) }
  ])
})
const endpoints = computed<RecordCell[][]>(() =>
  routes.value.filter(route => !routeErrors.value || route.serverErrors).map(route => [
    { value: (route.method || '—') + ' ' + (route.path || 'Unknown route'), mono: true },
    { value: number(route.requests), sort: route.requests },
    { value: number(route.errors), sort: route.errors, tone: route.errors ? 'warning' : undefined },
    { value: number(route.serverErrors), sort: route.serverErrors, tone: route.serverErrors ? 'danger' : undefined },
    { value: formatDuration(route.averageLatencyMs), sort: route.averageLatencyMs },
    { value: formatDuration(route.p95LatencyMs), sort: route.p95LatencyMs },
    { value: formatDate(route.lastSeenAt, true), sort: route.lastSeenAt }
  ])
)
const requests = computed<RecordCell[][]>(() =>
  (traffic.value.recentRequests || [])
    .filter(r => requestStatus.value === 'all' || (r.status != null && (
      requestStatus.value === 'ok' ? r.status < 400 : String(r.status)[0] === requestStatus.value[0]
    )))
    .map(r => [
      { value: r.path || 'Unknown route', mono: true },
      { value: r.method || '—' },
      { value: String(r.status ?? '—'), sort: r.status, tone: responseTone(r.status) },
      { value: formatDuration(r.durationMs), sort: r.durationMs },
      { value: formatDate(r.at, true), sort: r.at }
    ])
)
const codes = computed(() => [
  { title: 'Successful', tone: 'success', count: traffic.value.statusCodes?.successful },
  { title: '4xx · Client', tone: 'warning', count: traffic.value.statusCodes?.['4xx'] },
  { title: '5xx · Server', tone: 'danger', count: traffic.value.statusCodes?.['5xx'] }
])
const voteGroups = computed(() => [
  { label: 'Wiki pages', source: 'pages' as const, summary: props.report.pageFeedback?.summary },
  { label: 'Setup Doctor', source: 'doctor' as const, summary: props.report.setupDoctorFeedback?.summary }
])
const services = computed(() => Object.entries(props.report.integrations ?? {}).filter(([key]) => key !== 'adminDashboard'))
</script>

<template>
  <div :class="summary ? 'ad-grid wide' : 'detail-chart'">
    <TrafficPlot :traffic="traffic" :range="range" :compact="summary" @details="emit('go', { tab: 'traffic' })" />
    <section v-if="summary" class="ad-box priorities">
      <div class="ad-box-head ad-split">
        <h3>Needs attention</h3>
        <span v-if="actions.length" class="ad-pill muted">{{ actions.length }}</span>
      </div>
      <div v-if="actions.length" class="attention">
        <button v-for="(action, index) in actions.slice(0, showAll ? actions.length : 4)" :key="index"
          type="button" @click="emit('go', action.target)">
          <i class="ad-pill" :class="action.tone === 'neutral' ? 'accent' : action.tone">
            <component :is="icons[action.target.tab]" :size="17" />
          </i>
          <span><strong>{{ action.title }}</strong><small>{{ action.detail }}</small></span>
          <ChevronRight class="muted" :size="15" />
        </button>
        <button v-if="actions.length > 4" type="button" class="ad-link" @click="showAll = !showAll">
          {{ showAll ? 'Show less' : 'Show all ' + actions.length }}
        </button>
      </div>
      <div v-else class="ad-empty">
        <CheckCheck class="success" :size="24" /><strong>Nothing flagged</strong>
        <p>No issues surfaced in this report.</p>
      </div>
    </section>
  </div>
  <template v-if="summary">
    <div class="ad-grid wide">
      <section class="ad-box">
        <div class="ad-box-head ad-split">
          <h3>Busiest endpoints</h3>
          <button type="button" class="ad-link" @click="emit('go', { tab: 'traffic' })">All endpoints <ArrowUpRight :size="15" /></button>
        </div>
        <AdminRecords title="Busiest endpoints" :headings="['Route', 'Requests', 'Errors', 'P95']"
          :rows="top" compact empty="No API requests yet." />
        <p class="ad-foot">Across all retained API requests, not page views.</p>
      </section>
      <section class="ad-box">
        <div class="ad-box-head ad-split">
          <h3>System resources</h3>
          <button type="button" class="ad-link" @click="emit('go', { tab: 'system' })">Details <ArrowUpRight :size="15" /></button>
        </div>
        <CapacityBars :runtime="report.runtime" />
        <p class="ad-foot">Uptime · {{ formatUptime(report.runtime?.uptimeSeconds) }}</p>
      </section>
    </div>
    <div class="ad-grid wide">
      <section class="ad-box">
        <div class="ad-box-head ad-split">
          <h3>Reader feedback</h3>
          <span class="ad-foot">Retained votes</span>
        </div>
        <div class="votes">
          <button v-for="group in voteGroups" :key="group.source" type="button"
            @click="emit('go', { tab: 'feedback', source: group.source })">
            <span>{{ group.label }}<ChevronRight :size="15" /></span>
            <strong>{{ group.summary?.total ? formatPercent(group.summary.helpRate) : '—' }}</strong>
            <small>{{ number(group.summary?.helpful) }} of {{ number(group.summary?.total) }} helpful</small>
          </button>
        </div>
      </section>
      <section class="ad-box shortcuts">
        <div class="ad-box-head"><h3>Integrations</h3></div>
        <button type="button" @click="emit('go', { tab: 'keys' })">
          <FolderKey :size="17" /> API keys
          <span>{{ services.filter(([, enabled]) => enabled).length }} / {{ services.length }} configured</span>
          <ChevronRight :size="15" />
        </button>
        <button type="button" @click="emit('go', { tab: 'knowledge' })">
          <Sparkles :size="17" /> AI index
          <span>{{ report.knowledge?.rebuilding ? 'Rebuilding' : report.knowledge?.loaded ? 'Loaded' : 'Not loaded' }}</span>
          <ChevronRight :size="15" />
        </button>
      </section>
    </div>
  </template>
  <template v-else>
    <section class="ad-box period">
      <div><span>Peak per {{ unit }}</span><strong>{{ number(period.peak) }}</strong></div>
      <div><span>Mean per {{ unit }}</span><strong>{{ formatNumber(period.mean, 1) }}</strong></div>
      <div><span>4xx responses</span><strong>{{ number(period.errors - period.serverErrors) }}</strong></div>
      <div><span>5xx responses</span><strong>{{ number(period.serverErrors) }}</strong></div>
    </section>
    <section class="ad-box">
      <header class="ad-box-head">
        <h3>Endpoint performance</h3><p>Retained requests across all periods. Errors include both 4xx and 5xx responses.</p>
      </header>
      <AdminRecords title="Endpoints" :headings="['Endpoint', 'Requests', 'Errors', '5xx', 'Mean', 'P95', 'Last seen']"
        :sort-by="routeErrors ? 3 : 1" :rows="endpoints" :empty="routeErrors ? 'No endpoints with 5xx errors.' : 'No API requests yet.'">
        <label class="tool-group"><input v-model="routeErrors" type="checkbox" /> With 5xx errors only</label>
      </AdminRecords>
    </section>
    <section class="ad-box">
      <div class="ad-box-head ad-split">
        <h3>Recent requests</h3><span class="ad-foot">{{ number(traffic.activeRequests) }} in flight</span>
      </div>
      <AdminRecords title="Requests" :headings="['Path', 'Method', 'Status', 'Duration', 'Time']"
        :sort-by="4" :rows="requests" empty="No matching recent requests.">
        <select v-model="requestStatus" class="tool-input" aria-label="Response status">
          <option value="all">All responses</option><option value="ok">Successful</option>
          <option value="4xx">4xx errors</option><option value="5xx">5xx errors</option>
        </select>
      </AdminRecords>
    </section>
    <div class="ad-grid">
      <section class="ad-box">
        <div class="ad-box-head ad-split"><h3>All responses</h3><span class="ad-foot">{{ number(traffic.totalRequests) }} total</span></div>
        <dl class="ad-facts responses">
          <div v-for="code in codes" :key="code.title">
            <dt>{{ code.title }}</dt><dd :class="code.tone">{{ number(code.count) }}</dd>
            <dd>{{ formatPercent(traffic.totalRequests && code.count != null ? code.count / traffic.totalRequests : null) }}</dd>
          </div>
          <div><dt>Overall error rate</dt><dd>{{ formatPercent(traffic.errorRate) }}</dd></div>
          <div><dt>Mean latency</dt><dd>{{ formatDuration(traffic.averageLatencyMs) }}</dd></div>
          <div><dt>P95 latency · Recent samples</dt><dd>{{ formatDuration(traffic.p95LatencyMs) }}</dd></div>
        </dl>
      </section>
      <section class="ad-box">
        <div class="ad-box-head"><h3>Client activity</h3></div>
        <dl class="ad-facts">
          <div><dt>Unique API clients · 1h</dt><dd>{{ clientCount(traffic, '1h') }}</dd></div>
          <div><dt>Unique API clients · 24h</dt><dd>{{ clientCount(traffic, '24h') }}</dd></div>
        </dl>
        <p class="ad-foot">Estimated from anonymous request signatures. A “+” indicates that counting reached its limit. Static wiki visits and admin requests are not included.</p>
      </section>
    </div>
  </template>
</template>

<style scoped>
.detail-chart { display: grid; }
.priorities { padding-bottom: 9px; }
.priorities .ad-box-head { padding-bottom: 8px; }
.priorities .ad-empty { flex: 1; }
.attention { display: grid; align-content: start; padding-inline: var(--pad); }
.attention button:not(.ad-link) {
  display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: 12px;
  align-items: center; padding: 16px 0; text-align: start; font-size: 13px;
}
.attention button:not(.ad-link) + button:not(.ad-link) { border-top: 1px solid var(--hairline); }
.attention .ad-pill { width: 33px; height: 33px; justify-content: center; }
.attention .ad-link { padding: 8px 0; }
.attention button strong { display: block; font-weight: 570; line-height: 1.4; }
.attention button small {
  display: block; color: var(--dim); margin-top: 3px; font-size: 12px; line-height: 1.5;
}
.attention button:hover strong, .shortcuts button:hover, .votes button:hover span { color: var(--accent); }
.period.ad-box { flex-direction: row; flex-wrap: wrap; padding: var(--pad); gap: 12px; }
.period > div { flex: 1 1 140px; }
.period span, .votes span, .votes small { font-size: 13px; color: var(--dim); }
.period strong, .votes strong { display: block; font-size: 23px; letter-spacing: -.04em; font-weight: 620; }
.votes { display: grid; grid-template-columns: 1fr 1fr; gap: var(--pad); padding: 0 var(--pad) var(--pad); }
.votes button { text-align: start; }
.votes button + button { border-left: 1px solid var(--rule); padding-left: var(--pad); }
.votes span { display: flex; align-items: center; gap: 4px; font-weight: 500; }
.votes small { font-size: 12px; }
.shortcuts { padding-bottom: 10px; }
.shortcuts button {
  display: flex; gap: 8px; margin-inline: var(--pad); padding-block: 14px;
  border-top: 1px solid var(--hairline); align-items: center; font-size: 13px;
}
.shortcuts button span { margin-left: auto; font-size: 12px; color: var(--dim); }
.responses dd + dd { width: 65px; }
select { width: auto; }
@container admin (max-width: 955px) and (min-width: 610px) {
  .attention { grid-template-columns: 1fr 1fr; gap: 0 var(--pad); }
  .attention button:not(.ad-link) + button:not(.ad-link):nth-child(2) { border-top: none; }
}
@container admin (max-width: 520px) {
  .period > div { flex-basis: 40%; }
  .attention button:not(.ad-link) { padding-block: 13px; }
}
</style>
