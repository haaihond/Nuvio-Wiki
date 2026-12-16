<script setup lang="ts">
import { computed } from 'vue'
import { capacityPercent, formatBytes, formatExactNumber, finiteNumber } from './format'
import type { RuntimeOverview } from './report'
const props = defineProps<{ runtime?: RuntimeOverview | null }>()
const rows = computed(() => {
  const { systemMemory, memory, disk, cpuCount, loadAverage } = props.runtime || {}
  const values = [
    { label: 'Memory', data: systemMemory },
    { label: 'Node heap', data: { used: memory?.heapUsed, total: memory?.heapTotal } },
    { label: 'Storage', data: disk }
  ].map(({ label, data }) => ({
    label, percent: capacityPercent(data), detail: data ? formatBytes(data.used) + ' / ' + formatBytes(data.total) : 'Unavailable'
  }))
  const load = finiteNumber(loadAverage?.[0])
  values.push({
    label: 'Load per CPU',
    percent: load !== null && cpuCount && cpuCount > 0 ? (load / cpuCount) * 100 : null,
    detail: '1 min · ' + formatExactNumber(cpuCount) + ' CPUs'
  })
  return values
})
</script>
<template>
  <ul class="capacity">
    <li v-for="row in rows" :key="row.label">
      <div><span>{{ row.label }}</span><small>{{ row.detail }}</small>
        <strong>{{ row.percent == null ? '—' : row.percent.toFixed(1) + '%' }}</strong>
      </div>
      <div class="ad-line" aria-hidden="true" :class="{ warning: row.percent && row.percent >= 90 }">
        <i :style="{ width: Math.min(100, row.percent ?? 0) + '%' }"></i>
      </div>
    </li>
  </ul>
</template>
<style scoped>
.capacity { display: grid; gap: 19px; padding: 4px var(--pad) 14px; align-content: start; }
.capacity li > div:first-child {
  display: flex; flex-wrap: wrap; align-items: baseline; gap: 5px 8px;
  font-size: 13px; font-weight: 500; margin-bottom: 8px;
}
.capacity small { margin-left: auto; color: var(--dim); font-size: 12px; font-weight: 400; }
.capacity strong { min-width: 46px; text-align: end; font-weight: 560; }
.capacity .ad-line i { opacity: .8; }
</style>
