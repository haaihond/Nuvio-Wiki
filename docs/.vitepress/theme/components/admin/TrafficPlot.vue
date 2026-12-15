<script setup lang="ts">
import { computed, ref, watch } from 'vue'

export interface TrafficPoint {
  at?: string | null
  requests?: number | null
  errors?: number | null
  averageLatencyMs?: number | null
}

const props = defineProps<{
  points: TrafficPoint[]
  interval: 'minutes' | 'hours'
  compact?: boolean
}>()

const selected = ref<string | null>(null)
const index = computed(() => {
  const match = selected.value ? props.points.findIndex((point) => point.at === selected.value) : -1
  return match >= 0 ? match : props.points.length - 1
})
const current = computed(() => props.points[index.value])
const maximum = computed(() => Math.max(
  1, ...props.points.flatMap(point => [point.requests ?? 0, point.errors ?? 0])
))
const x = (n: number) => props.points.length < 2 ? 500 : 1000 * n / (props.points.length - 1)
const y = (count: number | null | undefined) => 200 - 200 * (count ?? 0) / maximum.value
const lines = computed(() => (['requests', 'errors'] as const).map(key => ({
  key,
  path: props.points.map((point, n) => `${x(n)},${y(point[key])}`).join(' ')
})))
const timeFormat = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' })

function formatTime(date?: string | null) {
  return date && Number.isFinite(Date.parse(date)) ? timeFormat.format(new Date(date)) : '—'
}

function formatNumber(count?: number | null) {
  return count == null ? '—' : count.toLocaleString()
}

const description = computed(() => {
  const sample = current.value
  if (!sample) return ''
  const average = sample.averageLatencyMs == null ? '' : `, ${Math.round(sample.averageLatencyMs)} ms average`
  return `${formatTime(sample.at)}: ${formatNumber(sample.requests)} requests, ${formatNumber(sample.errors)} errors${average}`
})

function selectSample(event: Event) {
  const input = event.target as HTMLInputElement
  selected.value = props.points[input.valueAsNumber]?.at ?? null
}

function previewSample(event: PointerEvent) {
  if (event.pointerType !== 'mouse') return
  const bounds = (event.currentTarget as HTMLInputElement).getBoundingClientRect()
  const fraction = Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width))
  selected.value = props.points[Math.round(fraction * (props.points.length - 1))]?.at ?? null
}

watch(() => props.interval, () => { selected.value = null })
</script>

<template>
  <figure v-if="points.length && current" class="traffic-figure">
    <figcaption class="tool-group tool-hint">
      <time :datetime="current.at || undefined">{{ formatTime(current.at) }}</time>
      <span class="series requests">Requests <b>{{ formatNumber(current.requests) }}</b></span>
      <span class="series errors">Errors <b>{{ formatNumber(current.errors) }}</b></span>
      <span v-if="current.averageLatencyMs != null" class="latency">
        Average {{ Math.round(current.averageLatencyMs).toLocaleString() }} ms
      </span>
    </figcaption>
    <div class="graph" :class="{ compact }">
      <div class="y-axis tool-hint" aria-hidden="true">
        <span>{{ formatNumber(maximum) }}</span>
        <span>0</span>
      </div>
      <div class="plot">
        <div v-if="compact" class="columns" aria-hidden="true">
          <div
            v-for="(sample, pointIndex) in points"
            :key="pointIndex"
            class="column"
            :class="{ selected: pointIndex === index }"
          >
            <i :style="{ height: `${100 * (sample.requests || 0) / maximum}%` }"></i>
            <i class="error-bar" :style="{ height: `${100 * (sample.errors || 0) / maximum}%` }"></i>
          </div>
        </div>
        <template v-else>
          <svg viewBox="0 0 1000 200" preserveAspectRatio="none" aria-hidden="true">
            <polyline
              v-for="line in lines"
              :key="line.key"
              :class="line.key"
              :points="line.path"
              fill="none"
              stroke="currentColor"
              vector-effect="non-scaling-stroke"
              stroke-width="2"
              stroke-linejoin="round"
            />
            <line :x1="x(index)" :x2="x(index)" y1="0" y2="200" stroke="currentColor" opacity=".3" />
          </svg>
          <span
            v-for="line in lines"
            :key="line.key"
            class="point"
            :class="line.key"
            :style="{ left: `${x(index) / 10}%`, top: `${y(current[line.key]) / 2}%` }"
          ></span>
        </template>
        <input
          v-if="points.length > 1"
          class="sample-picker"
          type="range"
          :aria-label="interval === 'minutes' ? 'Inspect traffic by minute' : 'Inspect traffic by hour'"
          :aria-valuetext="description"
          min="0"
          :max="points.length - 1"
          step="1"
          :value="index"
          @input="selectSample"
          @pointermove="previewSample"
        />
      </div>
      <div v-if="points.length > 1" class="x-axis tool-hint" aria-hidden="true">
        <span>{{ formatTime(points[0].at) }}</span>
        <span>{{ formatTime(points[points.length - 1].at) }}</span>
      </div>
    </div>
  </figure>
  <p v-else class="tool-hint">No traffic samples for this time range.</p>
</template>

<style scoped>
.traffic-figure { margin: 0; min-width: 0; }
figcaption { gap: 6px 16px; }
figcaption b { font-weight: 600; color: var(--color-fd-foreground); }
.latency { margin-inline-start: auto; }
.series { display: flex; align-items: center; gap: 5px; }
.series::before {
  width: 8px;
  height: 8px;
  border-radius: 2px;
  background: currentColor;
  content: '';
}
.errors { color: var(--tool-danger); }
.requests { color: var(--color-fd-primary); }
.graph {
  display: grid;
  grid-template-columns: max-content minmax(0, 1fr);
  gap: 8px 14px;
  margin-block: 20px 0;
  padding-inline-end: 6px;
}
.y-axis, .x-axis { display: flex; justify-content: space-between; font-size: 12px; }
.y-axis { flex-direction: column; margin-block: -6px; }
.x-axis { grid-column: 2; }
.plot {
  position: relative;
  height: 184px;
  border-block: 1px solid var(--color-fd-border);
}
.plot::before {
  position: absolute;
  inset: 50% 0 auto;
  border-top: 1px dashed var(--color-fd-border);
  content: '';
}
.plot svg, .sample-picker, .columns {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  margin: 0;
  padding: 0;
  overflow: visible;
}
.point {
  position: absolute;
  width: 9px;
  height: 9px;
  border: 1px solid var(--color-fd-card);
  border-radius: 50%;
  background: currentColor;
  transform: translate(-50%, -50%);
}
.sample-picker {
  cursor: crosshair;
  background: transparent;
  opacity: 0;
}
.plot:has(.sample-picker:focus-visible) {
  outline: 2px solid var(--color-fd-ring);
  outline-offset: 5px;
}
.compact .plot { height: 132px; }
.columns { display: flex; gap: clamp(2px, 0.6cqi, 8px); }
.column { position: relative; flex: 1; }
.column i {
  position: absolute;
  inset: auto 0 0;
  border-radius: 3px 3px 0 0;
  background: var(--color-fd-primary);
  opacity: .64;
}
.column i.error-bar { background: var(--tool-danger); opacity: 1; }
.column.selected { background: var(--color-fd-accent); }
.column.selected i { opacity: 1; }

@container admin (max-width: 530px) {
  .latency { width: 100%; }
  .plot { height: 144px; }
  .compact .plot { height: 100px; }
  .graph { gap: 8px; }
}
</style>
