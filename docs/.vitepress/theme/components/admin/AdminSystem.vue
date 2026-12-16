<script setup lang="ts">
import { computed } from 'vue'
import { ArrowUpRight, CircleCheck, Info } from '@lucide/vue'
import type { AdminOverview, Destination } from './report'
import { formatDate, formatExactNumber as number, formatBytes, formatPercent, formatUptime, objectEntries } from './format'
import CapacityBars from './CapacityBars.vue'

const props = defineProps<{ report: AdminOverview, knowledge: boolean }>()
const emit = defineEmits<{ go: [destination: Destination] }>()
const runtime = computed(() => props.report.runtime || {})
const security = computed(() => props.report.security || {})
const ai = computed(() => props.report.knowledge || {})
const ready = computed(() => props.report.integrations?.gemini)
const aiState = computed(() =>
  ai.value.rebuilding ? 'Rebuilding' : ai.value.loaded == null ? 'Unknown' : ai.value.loaded ? 'Loaded' : 'Not loaded')
const diagnostics = computed(() => [
  { title: 'File search', active: ai.value.mode === 'file-search', entries: objectEntries(ai.value.fileSearch) },
  { title: 'Knowledge cache', active: ai.value.mode === 'cache', entries: objectEntries(ai.value.cache) }
])
const memory = computed(() => [
  ['Resident set', formatBytes(runtime.value.memory?.rss)],
  ['Heap used', formatBytes(runtime.value.memory?.heapUsed)],
  ['Allocated heap', formatBytes(runtime.value.memory?.heapTotal)],
  ['External memory', formatBytes(runtime.value.memory?.external)],
  ['Event loop utilization', formatPercent(runtime.value.eventLoop?.utilization)],
  ['Active time', formatUptime((runtime.value.eventLoop?.activeMs ?? 0) / 1000)]
])
const process = computed(() => [
  ['Environment', runtime.value.environment || '—'],
  ['Started', formatDate(runtime.value.startedAt)],
  ['Uptime', formatUptime(runtime.value.uptimeSeconds)],
  ['Operating system', runtime.value.platform || '—'],
  ['Architecture', runtime.value.arch || '—'],
  ['Node version', runtime.value.nodeVersion || '—'],
  ['Logical CPUs', number(runtime.value.cpuCount)],
  ['Load · 1, 5, 15 minutes', runtime.value.loadAverage?.map(n => number(n)).join(' / ') || '—']
])
const session = computed(() => [
  ['Active sessions', number(security.value.activeSessions)],
  ['Session ends', formatDate(security.value.currentSessionExpiresAt, true)],
  ['Idle limit', security.value.idleTtlMs ? formatUptime(security.value.idleTtlMs / 1000) : '—'],
  ['Successful sign-ins', number(security.value.counters?.unlockSucceeded)],
  ['Failed attempts', number(security.value.failedAttempts)],
  ['Last failed attempt', formatDate(security.value.lastFailedAt, true)],
  ['Rate limited', number(security.value.rateLimitedAttempts)]
])
const summaries = computed(() => [
  { title: 'Process memory and activity', rows: memory.value },
  { title: 'Runtime', rows: process.value },
  { title: 'Admin access', rows: session.value }
])
</script>
<template>
  <template v-if="knowledge">
    <div v-if="ready === false" class="ad-notice warning">
      <Info :size="17" /><span>Ask AI is unavailable until a Gemini API key is configured.</span>
      <button type="button" class="ad-link" @click="emit('go', { tab: 'keys', provider: 'gemini' })">Set up key <ArrowUpRight :size="15" /></button>
    </div>
    <div class="ad-grid">
      <section class="ad-box">
        <div class="ad-box-head ad-split">
          <h3>Ask AI</h3>
          <button type="button" class="ad-link" @click="emit('go', { tab: 'keys', provider: 'gemini' })">Gemini key <ArrowUpRight :size="15" /></button>
        </div>
        <dl class="ad-facts">
          <div><dt>Model</dt><dd>{{ ai.model || '—' }}</dd></div>
          <div><dt>Knowledge mode</dt><dd>{{ ai.mode || '—' }}</dd></div>
          <div><dt>Index status</dt><dd :class="ai.loaded && !ai.rebuilding ? 'success' : 'warning'">{{ aiState }}</dd></div>
          <div><dt>Gemini key</dt><dd>{{ ready == null ? 'Unknown' : ready ? 'Configured' : 'Missing' }}</dd></div>
        </dl>
      </section>
      <section class="ad-box">
        <div class="ad-box-head"><h3>Wiki and metadata</h3></div>
        <dl class="ad-facts">
          <div><dt>English pages on disk</dt><dd>{{ number(ai.content?.pageCount) }}</dd></div>
          <div><dt>Content size</dt><dd>{{ formatBytes(ai.content?.totalBytes) }}</dd></div>
          <div><dt>Last file change</dt><dd>{{ formatDate(ai.content?.lastUpdatedAt) }}</dd></div>
          <div><dt>Metadata cache</dt><dd>{{ number(report.content?.metadataEntries) }} entries · {{ formatBytes(report.content?.metadataCacheBytes) }}</dd></div>
        </dl>
      </section>
      <section v-for="item in diagnostics" :key="item.title" class="ad-box">
        <div class="ad-box-head ad-split">
          <h3>{{ item.title }}</h3>
          <span v-if="item.active" class="ad-pill accent"><CircleCheck :size="14" /> Selected</span>
        </div>
        <dl v-if="item.entries.length" class="ad-facts">
          <div v-for="row in item.entries" :key="row.key"><dt>{{ row.label }}</dt><dd>{{ row.value }}</dd></div>
        </dl>
        <p v-else class="ad-empty">No diagnostics reported.</p>
      </section>
    </div>
  </template>
  <div v-else class="ad-grid">
    <section class="ad-box">
      <div class="ad-box-head"><h3>System resources</h3></div>
      <CapacityBars :runtime="runtime" />
    </section>
    <section v-for="group in summaries" :key="group.title" class="ad-box">
      <div class="ad-box-head"><h3>{{ group.title }}</h3></div>
      <dl class="ad-facts">
        <div v-for="item in group.rows" :key="item[0]"><dt>{{ item[0] }}</dt><dd>{{ item[1] }}</dd></div>
      </dl>
      <p v-if="group.title === 'Admin access'" class="ad-foot">Sign-in counts reset at startup. Closing this panel does not sign you out.</p>
    </section>
  </div>
</template>
