<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Search } from '@lucide/vue'
import { formatExactNumber } from './format'

export type RecordCell = {
  value: string
  detail?: string
  sort?: number | string | null
  mono?: boolean
  tone?: string
  bar?: number
}
const props = withDefaults(defineProps<{
  title: string
  headings: string[]
  rows: RecordCell[][]
  empty: string
  sortBy?: number
  compact?: boolean
}>(), { sortBy: 0 })
const column = ref(props.sortBy)
const descending = ref(props.sortBy !== 0)
const filter = ref('')
const start = ref(0)
const wrapper = ref<HTMLElement>()
const table = ref<HTMLTableElement>()
const size = ref(12)
let resize: ResizeObserver | undefined
onMounted(() => {
  if (props.compact || !wrapper.value) return
  resize = new ResizeObserver(([entry]) => {
    // At the card breakpoint each row wraps into several lines.
    const limit = entry.contentRect.width <= 680 ? 5 : 12
    if (limit === size.value) return
    size.value = limit
    start.value = Math.floor(start.value / limit) * limit
  })
  resize.observe(wrapper.value)
})
onBeforeUnmount(() => resize?.disconnect())
function turn(direction: number) {
  start.value += direction * size.value
  nextTick(() => {
    table.value?.focus({ preventScroll: true })
    table.value?.scrollIntoView({ block: 'start' })
  })
}
const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })
const sorted = computed(() => {
  if (props.compact) return props.rows
  const term = filter.value.trim().toLocaleLowerCase()
  const rows = term ? props.rows.filter(row => row.some(cell =>
    (cell.value + ' ' + (cell.detail || '')).toLocaleLowerCase().includes(term))) : [...props.rows]
  const key = (item: RecordCell) => item.sort === undefined ? item.value : item.sort
  return rows.sort((a, b) => {
    const x = key(a[column.value]), y = key(b[column.value])
    if (x == null || y == null) return x == null ? y == null ? 0 : 1 : -1
    const order = typeof x === 'number' && typeof y === 'number' ? x - y : collator.compare(String(x), String(y))
    return descending.value ? -order : order
  })
})
const visible = computed(() => props.compact ? sorted.value : sorted.value.slice(start.value, start.value + size.value))
function sort(index: number) {
  descending.value = column.value === index ? !descending.value : index !== 0
  column.value = index
  start.value = 0
}
watch(filter, () => { start.value = 0 })
watch(() => sorted.value.length, count => {
  if (start.value >= count) start.value = Math.max(0, Math.ceil(count / size.value) - 1) * size.value
})
</script>

<template>
  <div ref="wrapper" class="records" :class="{ compact }">
    <div v-if="!compact" class="controls ad-split">
      <label class="ad-search">
        <Search :size="16" /><input v-model="filter" class="tool-input" type="search" autocomplete="off" spellcheck="false"
          :aria-label="'Filter ' + title" :placeholder="'Filter ' + title.toLowerCase() + '…'" />
      </label>
      <slot />
      <div class="sort">
        <select class="tool-input" :value="column" :aria-label="'Sort ' + title + ' by'"
          @change="sort(Number(($event.target as HTMLSelectElement).value))">
          <option v-for="(label, i) of headings" :key="label" :value="i">{{ label }}</option>
        </select>
        <button type="button" class="ad-icon" :aria-label="descending ? 'Sort ascending' : 'Sort descending'" @click="sort(column)">
          <ArrowDown v-if="descending" /><ArrowUp v-else />
        </button>
      </div>
    </div>
    <p v-if="!visible.length" class="ad-empty" role="status">
      {{ filter ? 'Nothing matches this filter.' : empty }}
      <button v-if="filter" type="button" class="ad-link" @click="filter = ''">Clear filter</button>
    </p>
    <table v-else ref="table" tabindex="-1" :aria-label="title">
      <thead>
        <tr>
          <th v-for="(heading, i) in headings" :key="heading" scope="col"
            :aria-sort="!compact && column === i ? descending ? 'descending' : 'ascending' : undefined">
            <template v-if="compact">{{ heading }}</template>
            <span v-else class="small-heading">{{ heading }}</span>
            <button v-if="!compact" type="button" @click="sort(i)">
              {{ heading }}
              <ArrowUpDown v-if="column !== i" :size="13" />
              <ArrowDown v-else-if="descending" :size="13" />
              <ArrowUp v-else :size="13" />
            </button>
          </th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="(row, index) in visible" :key="index">
          <td v-for="(cell, i) in row" :key="headings[i]">
            <span class="column-label" aria-hidden="true">{{ headings[i] }}</span>
            <div class="value" :class="{ 'ad-mono': cell.mono }">
              <i v-if="cell.bar != null" class="ad-line" aria-hidden="true"><i :style="{ width: cell.bar + '%' }"></i></i>
              <span :class="cell.tone">{{ cell.value }}</span>
            </div>
            <span v-if="cell.detail" class="detail">{{ cell.detail }}</span>
          </td>
        </tr>
      </tbody>
    </table>
    <div v-if="!compact && sorted.length > size" class="pager ad-split">
      <span role="status">{{ formatExactNumber(start + 1) }}–{{ formatExactNumber(start + visible.length) }} of {{ formatExactNumber(sorted.length) }}</span>
      <div class="tool-group">
        <button type="button" class="tool-btn tool-btn--sm" :disabled="!start"
          :aria-label="'Previous ' + title" @click="turn(-1)"><ChevronLeft /></button>
        <button type="button" class="tool-btn tool-btn--sm" :disabled="start + size >= sorted.length"
          :aria-label="'Next ' + title" @click="turn(1)"><ChevronRight /></button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.records { container: records / inline-size; padding: 0 var(--pad) 8px; }
table { width: 100%; border-collapse: collapse; font-size: 13px; }
.controls { margin-bottom: 14px; }
.ad-search { width: min(100%, 340px); }
th, td { padding: 12px 9px; text-align: end; line-height: 1.5; }
th { padding-block: 9px; color: var(--dim); font-size: 12px; font-weight: 500; }
th button { display: inline-flex; gap: 5px; align-items: center; }
th:not([aria-sort]) button svg { opacity: .48; }
th[aria-sort], th button:hover { color: var(--accent); }
tr { border-bottom: 1px solid var(--hairline); }
tbody tr:last-child { border-bottom: none; }
tbody tr:hover { background: color-mix(in srgb, var(--soft) 70%, transparent); }
th:first-child, td:first-child { max-width: 24rem; text-align: start; padding-inline-start: 0; }
th:last-child, td:last-child { padding-inline-end: 0; }
td:first-child { font-weight: 530; overflow-wrap: anywhere; }
th, td:not(:first-child) { white-space: nowrap; }
.value { display: flex; justify-content: flex-end; align-items: center; gap: 8px; }
td:first-child .value { justify-content: flex-start; }
.ad-mono { font-size: 12px; }
.ad-line { flex: 0 0 min(4vw, 65px); height: 5px; margin-right: auto; }
.ad-line i { opacity: .73; }
td:has(.ad-line) { min-width: 124px; }
.detail { display: block; font-size: 12px; color: var(--dim); font-weight: 400; margin-top: 2px; }
.column-label, .small-heading, .sort { display: none; }
.pager { padding-block: 12px 4px; border-top: 1px solid var(--rule); font-size: 12px; color: var(--dim); }
@container records (max-width: 805px) {
  .records:not(.compact) th, .records:not(.compact) td { padding-inline: 5px; }
  .records:not(.compact) th:not([aria-sort]) button svg { display: none; }
}
@container records (max-width: 680px) {
  .records:not(.compact) table, .records:not(.compact) tbody { display: block; }
  .records:not(.compact) thead {
    position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); pointer-events: none;
  }
  /* Preserve table headings for assistive technology. Only the duplicate
     sort buttons are hidden; the mobile selector replaces them. */
  .records:not(.compact) thead button { display: none; }
  .records:not(.compact) .small-heading { display: inline; }
  .records:not(.compact) tbody tr {
    display: grid; grid-template-columns: repeat(auto-fit, minmax(min(103px, 100%), 1fr));
    gap: 8px 12px; padding-block: 14px;
  }
  .records:not(.compact) td { min-width: 0; padding: 0; text-align: start; white-space: normal; }
  .records:not(.compact) td:first-child { grid-column: 1 / -1; max-width: none; }
  .records:not(.compact) .value { justify-content: start; }
  .records:not(.compact) .column-label { overflow-wrap: anywhere; }
  .records:not(.compact) .column-label { display: block; font-size: 12px; color: var(--dim); }
  .sort { display: flex; align-items: center; gap: 5px; }
  .sort select { min-width: 105px; font-size: 14px; }
}
@container records (max-width: 490px) {
  .compact :is(td, th) { padding-inline: 3px; font-size: 12px; }
  .compact th:first-child, .compact td:first-child { padding-inline-start: 0; }
  .compact .ad-mono { font-size: 11px; }
  .compact .ad-line { display: none; }
  .compact td:has(.ad-line) { min-width: 0; }
  .ad-search { width: 100%; }
}
</style>
