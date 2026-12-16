<script setup lang="ts">
import { computed, ref } from 'vue'
import { Search } from '@lucide/vue'
import { formatDate, formatExactNumber as number } from './format'
import type { ServerLogsOverview, LogLevel } from './report'

const props = defineProps<{ logs?: ServerLogsOverview | null, level?: LogLevel }>()
const level = ref<LogLevel | 'all'>(props.level ?? 'all')
const filter = ref('')
const levels = { all: 'All levels', error: 'Errors', warn: 'Warnings', info: 'Info', debug: 'Debug' }
const tones = { error: 'danger', warn: 'warning', info: 'accent', debug: 'muted' }
const matches = computed(() => {
  const term = filter.value.trim().toLocaleLowerCase()
  return (props.logs?.entries || []).filter(entry =>
    (level.value === 'all' || (entry.level || 'info') === level.value) &&
    (!term || entry.message?.toLocaleLowerCase().includes(term)))
})
</script>
<template>
  <section class="ad-box">
    <div class="ad-box-head ad-split">
      <h3>Recent output</h3>
      <p>{{ number(logs?.retainedEntries) }} of {{ number(logs?.retentionLimit) }} lines retained</p>
    </div>
    <div class="controls">
      <label class="ad-search">
        <Search :size="16" /><input v-model="filter" class="tool-input" type="search" autocomplete="off" autocorrect="off"
          placeholder="Filter log messages…" aria-label="Filter log messages" spellcheck="false" />
      </label>
      <select v-model="level" class="tool-input" aria-label="Log level">
        <option v-for="(label, name) in levels" :key="name" :value="name">
          {{ label }} ({{ number(name === 'all' ? logs?.retainedEntries : logs?.counts?.[name]) }})
        </option>
      </select>
    </div>
    <div class="results ad-split">
      <span class="ad-foot" role="status">{{ matches.length }} matching {{ matches.length === 1 ? 'line' : 'lines' }} · Newest first</span>
      <button v-if="filter || level !== 'all'" class="ad-link" type="button" @click="level = 'all'; filter = ''">Clear filters</button>
    </div>
    <ul v-if="matches.length" aria-label="Recent server logs">
      <li v-for="(entry, index) in matches" :key="entry.id ?? index">
        <time :datetime="entry.at || undefined" class="muted">{{ formatDate(entry.at, true) }}</time>
        <span class="ad-pill" :class="tones[entry.level || 'info']">{{ entry.level || 'info' }}</span>
        <code>{{ entry.message || '—' }}</code>
      </li>
    </ul>
    <p v-else class="ad-empty">{{ filter || level !== 'all' ? 'No logs match these filters.' : 'No server output yet.' }}</p>
  </section>
</template>
<style scoped>
.controls { display: grid; grid-template-columns: minmax(0, 1fr) max-content; gap: 12px; padding-inline: var(--pad); }
.results { padding: 12px var(--pad); }
ul { padding: 0 var(--pad) 12px; }
li {
  display: grid; grid-template-columns: 165px 55px minmax(0, 1fr); align-items: baseline; gap: 13px;
  line-height: 1.6; font-size: 12px; padding: 12px 0; border-top: 1px solid var(--hairline);
}
li code { overflow-wrap: anywhere; font-size: 13px; white-space: pre-wrap; }
li .ad-pill { justify-content: center; text-transform: uppercase; font-size: 11px; }
@container admin (max-width: 730px) {
  li { grid-template-columns: minmax(0, 1fr) auto; gap: 6px; }
  li code { grid-column: 1 / -1; }
}
@container admin (max-width: 510px) {
  .controls { grid-template-columns: minmax(0, 1fr); }
}
</style>
