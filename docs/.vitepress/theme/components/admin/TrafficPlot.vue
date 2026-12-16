<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Activity, ArrowUpRight, CircleAlert, Timer, Users } from '@lucide/vue'
import { clamp, formatDate, formatDuration, formatExactNumber, formatNumber, formatPercent, formatTime } from './format'
import { clientCount, recent, totals } from './insights'
import type { TrafficOverview, TrafficPoint, TrafficWindow } from './report'

const props = defineProps<{ traffic: TrafficOverview, range: TrafficWindow, compact: boolean }>()
const emit = defineEmits<{ details: [] }>()
const points = computed(() => recent(props.traffic, props.range))
const total = computed(() => totals(points.value))
const unit = computed(() => props.range === '1h' || props.range === '2h' ? 'minute' : 'hour')
const metrics = computed(() => [
  { id: 'requests', label: 'Requests', icon: Activity, value: formatExactNumber(points.value.length ? total.value.requests : null) },
  { id: 'errors', label: 'Error rate', icon: CircleAlert, value: formatPercent(total.value.errorRate) },
  { id: 'latency', label: 'Mean latency', icon: Timer, value: formatDuration(total.value.averageLatencyMs) },
  ...(props.range === '48h' || props.range === '2h' ? [] : [{
    id: 'clients' as const, label: 'API clients', icon: Users, value: clientCount(props.traffic, props.range)
  }])
] as const)
type Metric = typeof metrics.value[number]['id']
const metric = ref<Metric>('requests')
const selected = ref<string | null>(null)
const keyboard = ref(false)
const inspecting = computed(() => selected.value != null || keyboard.value)
const index = computed(() => {
  const match = selected.value ? points.value.findIndex(p => p.at === selected.value) : -1
  return match >= 0 ? match : points.value.length - 1
})
const sample = computed(() => points.value[index.value])
const metricName = computed(() => metrics.value.find(item => item.id === metric.value)?.label)
function measure(point: TrafficPoint) {
  switch (metric.value) {
    case 'errors': return point.requests ? (point.errors || 0) * 100 / point.requests : 0
    case 'latency': return point.averageLatencyMs ?? 0
    case 'clients': return point.uniqueClients ?? 0
    default: return point.requests ?? 0
  }
}
function tick(value: number) {
  if (metric.value === 'errors') return Number(value.toPrecision(3)) + '%'
  if (metric.value === 'latency') return formatDuration(value)
  return value >= 10000 ? formatNumber(value, 1) : formatExactNumber(value)
}

const peak = computed(() => Math.max(0, ...points.value.map(measure)))
const step = computed(() => {
  const min = metric.value === 'errors' ? 0.01 : 1
  const raw = Math.max(peak.value / 4, min)
  const mag = 10 ** Math.floor(Math.log10(raw))
  const n = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find(v => v * mag >= raw) ?? 10
  return metric.value === 'errors' ? n * mag : Math.ceil(n * mag)
})
const maximum = computed(() => step.value * 4)
const x = (n: number) => points.value.length < 2 ? 500 : 1000 * n / (points.value.length - 1)
const y = (point: TrafficPoint) => 200 - 200 * measure(point) / maximum.value
// Cubic segments have horizontal tangents at each sample. No interpolation
// beyond the actual range, no smoothed-away error spikes.
const line = computed(() => points.value.map((point, i, data) => {
  if (!i) return 'M' + x(i) + ' ' + y(point)
  const inset = (x(i) - x(i - 1)) * .34
  return 'C' + (x(i - 1) + inset) + ' ' + y(data[i - 1]) + ' ' + (x(i) - inset) + ' ' + y(point) + ' ' + x(i) + ' ' + y(point)
}).join(' '))
const ticks = computed(() => Array.from({ length: Math.min(7, points.value.length) }, (_, i) =>
  points.value[Math.round(i * (points.value.length - 1) / Math.max(1, Math.min(6, points.value.length - 1)))]))
const description = computed(() => {
  const p = sample.value
  return p && formatDate(p.at) + ': ' + formatExactNumber(p.requests) + ' requests, ' +
    formatExactNumber(p.errors) + ' errors, ' + formatDuration(p.requests ? p.averageLatencyMs : null) +
    ' mean latency, ' + formatExactNumber(p.uniqueClients) + (p.uniqueClientsCapped ? '+' : '') + ' API clients'
})
function inspect(event: PointerEvent) {
  if (event.pointerType !== 'mouse') return
  const bounds = (event.currentTarget as HTMLInputElement).getBoundingClientRect()
  const fraction = clamp((event.clientX - bounds.left) / bounds.width, 0, 1)
  selected.value = points.value[Math.round(fraction * (points.value.length - 1))]?.at ?? null
}
function pick(event: Event) {
  selected.value = points.value[(event.target as HTMLInputElement).valueAsNumber]?.at ?? null
}
watch(() => props.range, value => {
  if ((value === '48h' || value === '2h') && metric.value === 'clients') metric.value = 'requests'
  selected.value = null
})
</script>

<template>
  <section class="ad-box activity" :class="{ compact }" aria-label="API activity">
    <div class="measures" role="group" aria-label="Chart metric">
      <button v-for="item in metrics" :key="item.id" type="button" :aria-pressed="metric === item.id"
        :aria-label="'Chart: ' + item.label" @click="metric = item.id">
        <span><component :is="item.icon" :size="15" />{{ item.label }}</span>
        <strong>{{ item.value }}</strong>
      </button>
    </div>
    <figure v-if="total.requests && points.length && sample" :class="{ errors: metric === 'errors' }">
      <div class="scale" aria-hidden="true">
        <span v-for="row in 5" :key="row">{{ tick((5 - row) * step) }}</span>
      </div>
      <div class="canvas" :style="{ '--pos': x(index) / 10 + '%', '--top': y(sample) / 2 + '%' }">
        <div class="gridlines" aria-hidden="true"><i v-for="i in 5" :key="i"></i></div>
        <svg viewBox="0 0 1000 200" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="admin-traffic-fill" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stop-color="currentColor" stop-opacity=".25" />
              <stop offset="100%" stop-color="currentColor" stop-opacity=".015" />
            </linearGradient>
          </defs>
          <path :d="line + 'L1000 200 L0 200 Z'" fill="url(#admin-traffic-fill)" />
          <path :d="line" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"
            vector-effect="non-scaling-stroke" />
        </svg>
        <i v-if="inspecting" class="guide" aria-hidden="true"></i>
        <i class="marker" aria-hidden="true"></i>
        <div v-if="inspecting" class="readout" :style="{ left: 'clamp(0px, calc(var(--pos) - 87px), 100% - 174px)' }" aria-hidden="true">
          <b>{{ formatDate(sample.at) }}</b>
          <span>Requests <strong>{{ formatExactNumber(sample.requests) }}</strong></span>
          <span>Errors <strong>{{ formatExactNumber(sample.errors) }}</strong></span>
          <span>Mean latency <strong>{{ formatDuration(sample.requests ? sample.averageLatencyMs : null) }}</strong></span>
          <span>Clients <strong>{{ formatExactNumber(sample.uniqueClients) }}{{ sample.uniqueClientsCapped ? '+' : '' }}</strong></span>
        </div>
        <input v-if="points.length > 1" type="range" min="0" :max="points.length - 1" :value="index"
          :aria-label="'Inspect traffic by ' + unit" :aria-valuetext="description" @input="pick" @pointermove="inspect"
          @pointerleave="!keyboard && (selected = null)" @focus="keyboard = true" @blur="keyboard = false; selected = null"
          @keydown.esc.stop.prevent="keyboard = false; selected = null" />
      </div>
      <div class="times" aria-hidden="true">
        <span v-for="point in ticks" :key="point.at || undefined" :title="formatDate(point.at)">{{ formatTime(point.at) }}</span>
      </div>
      <figcaption class="ad-split">
        <span class="chart-label">{{ metricName }} per {{ unit }} <span v-if="metric === 'clients'">· Estimated</span></span>
        <button v-if="compact" type="button" class="ad-link" @click="emit('details')">View traffic <ArrowUpRight :size="15" /></button>
        <span v-else class="ad-foot">Current {{ unit }} in progress</span>
      </figcaption>
    </figure>
    <div v-else class="ad-empty"><Activity :size="24" /><strong>No API traffic in this period</strong>
      <p>Static wiki visits and admin requests do not count.</p>
    </div>
  </section>
</template>

<style scoped>
.activity { container: activity / inline-size; }
.activity .ad-empty { flex: 1; min-height: 200px; }
.measures { display: flex; padding-inline: var(--pad); border-bottom: 1px solid var(--hairline); }
.measures button { flex: 1; text-align: start; padding: 21px 5px 17px 0; position: relative; }
.measures button::after {
  content: ''; position: absolute; bottom: -1px; left: 0; right: 12%; height: 2px; background: transparent;
  border-radius: 2px;
}
.measures button:last-child::after { right: 0; }
.measures button[aria-pressed=true]::after { background: var(--accent); }
.measures span {
  display: flex; align-items: center; gap: 7px; color: var(--dim); font-size: 13px; font-weight: 480;
}
.measures button:is([aria-pressed=true], :hover) span { color: var(--accent); }
.measures strong {
  display: block; font-size: clamp(22px, 3.9cqi, 29px); margin-top: 6px; line-height: 1.23;
  font-weight: 630; letter-spacing: -.048em;
}
figure {
  --signal: var(--accent);
  margin: 0; display: grid; flex: 1;
  grid-template-columns: max-content minmax(0, 1fr);
  grid-template-rows: minmax(210px, 1fr) auto auto;
  padding: 32px var(--pad) 19px; gap: 14px; align-items: stretch;
}
.compact figure { grid-template-rows: minmax(172px, 1fr) auto auto; }
figure.errors { --signal: var(--tool-danger); }
.scale, .times, .gridlines { display: flex; justify-content: space-between; color: var(--dim); font-size: 11px; }
.scale { flex-direction: column; text-align: end; margin-block: -8px; }
.times { grid-column: 2; }
.canvas { position: relative; margin-inline-end: 4px; color: var(--signal); }
.canvas svg, .canvas input, .gridlines {
  position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; padding: 0; overflow: visible;
}
.gridlines { flex-direction: column; }
.gridlines i { border-top: 1px dashed var(--rule); }
.gridlines i:last-child { border-top-style: solid; }
.guide { position: absolute; inset-block: 0; left: var(--pos); border-left: 1px dashed currentColor; }
.marker {
  width: 10px; height: 10px; border-radius: 50%; border: 2px solid var(--surface);
  background: currentColor; position: absolute; top: var(--top); left: var(--pos);
  transform: translate(-50%, -50%); box-shadow: 0 0 0 4px color-mix(in srgb, currentColor 12%, transparent);
}
.canvas input { opacity: 0; cursor: crosshair; }
.canvas:has(input:focus-visible) { outline: 2px solid var(--accent); outline-offset: 6px; }
.readout {
  pointer-events: none; position: absolute; top: 0; display: grid; gap: 3px; width: min(174px,100%);
  border-radius: 9px; border: 1px solid var(--rule); background: var(--surface); padding: 11px;
  color: var(--ink); font-size: 12px; box-shadow: 0 3px 20px rgb(0 0 0 / .1);
}
.readout b { font-weight: 600; margin-bottom: 3px; }
.readout span { display: flex; gap: 5px; justify-content: space-between; color: var(--dim); }
.readout strong { color: var(--ink); }
figcaption { grid-column: 1 / -1; margin-top: 4px; }
.chart-label { display: inline-flex; align-items: center; gap: 7px; font-size: 12px; color: var(--dim); }
.chart-label::before { content: ''; height: 8px; width: 8px; border-radius: 2px; background: var(--signal); flex: none; }
@container activity (max-width: 555px) {
  .measures { display: grid; grid-template-columns: repeat(2, 1fr); gap: 0 10px; }
  .measures button { padding: 14px 0 10px; }
  .measures button::after { right: 0; }
  .measures button:is(:nth-child(3):last-child) { grid-column: 1 / -1; }
  .measures span { font-size: 12px; gap: 5px; }
  .measures strong { margin-top: 3px; }
  .compact figure, figure { gap: 10px; grid-template-rows: minmax(135px, 1fr) auto auto; padding-block: 25px 16px; }
  .times span:nth-child(even):not(:last-child) { display:none; }
}
@container activity (max-width: 330px) {
  .chart-label { font-size: 11px; }
  .ad-link { font-size: 12px; }
}
</style>
