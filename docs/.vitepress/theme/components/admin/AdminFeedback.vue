<script setup lang="ts">
import { computed, ref } from 'vue'
import { ChevronDown, MessageSquareText, ThumbsDown, ThumbsUp } from '@lucide/vue'
import AdminRecords, { type RecordCell } from './AdminRecords.vue'
import { formatDate, formatExactNumber as number, formatPercent } from './format'
import type { AdminOverview, FeedbackBreakdown, PageFeedbackBreakdown } from './report'

const props = defineProps<{ report: AdminOverview, source?: 'pages' | 'doctor' }>()
const source = ref(props.source ?? 'pages')
const category = ref<'byArea' | 'byPlatform' | 'bySymptom'>('bySymptom')
const needsWork = ref(false)
const summary = computed(() => (source.value === 'pages'
  ? props.report.pageFeedback : props.report.setupDoctorFeedback)?.summary)
const recent = computed(() => (props.report.setupDoctorFeedback?.recent || [])
  .filter(record => !needsWork.value || record.helpful === false))
const votes = (entry: PageFeedbackBreakdown | FeedbackBreakdown): RecordCell[] => [
  { value: number(entry.total), sort: entry.total },
  { value: number(entry.helpful), sort: entry.helpful },
  { value: number(entry.notHelpful), sort: entry.notHelpful, tone: entry.notHelpful ? 'warning' : 'muted' },
  { value: entry.total ? formatPercent(entry.helpRate) : '—', sort: entry.helpRate }
]
const pageRows = computed<RecordCell[][]>(() => (props.report.pageFeedback?.byPage || []).map(entry => [
  { value: entry.title || entry.page || 'Unknown page', detail: entry.title && entry.page || undefined },
  ...votes(entry),
  { value: formatDate(entry.latestAt), sort: entry.latestAt }
]))
const doctorRows = computed<RecordCell[][]>(() => (props.report.setupDoctorFeedback?.[category.value] || []).map(entry => [
  { value: entry.label || 'Unknown' }, ...votes(entry)
]))
const categoryLabel = computed(() => ({ bySymptom: 'Symptom', byArea: 'Area', byPlatform: 'Platform' })[category.value])
const columns = ['Responses', 'Helpful', 'Needs work', 'Help rate']
</script>
<template>
  <div class="ad-split">
    <div class="ad-switch" role="group" aria-label="Feedback source">
      <button type="button" :aria-pressed="source === 'pages'" @click="source = 'pages'">Wiki pages</button>
      <button type="button" :aria-pressed="source === 'doctor'" @click="source = 'doctor'">Setup Doctor</button>
    </div>
    <p class="ad-foot">{{ number(summary?.retainedEntries) }} of {{ number(summary?.retentionLimit) }} anonymous responses retained</p>
  </div>
  <section class="ad-box ad-pad rating">
    <div class="summary">
      <div>
        <span>Help rate</span>
        <strong>{{ summary?.total ? formatPercent(summary?.helpRate) : '—' }}</strong>
      </div>
      <div><span><MessageSquareText :size="15" /> Responses</span><strong>{{ number(summary?.total) }}</strong></div>
      <div><span><ThumbsUp class="success" :size="15" /> Helpful</span><strong>{{ number(summary?.helpful) }}</strong></div>
      <div><span><ThumbsDown class="warning" :size="15" /> Needs work</span><strong>{{ number(summary?.notHelpful) }}</strong></div>
    </div>
    <div v-if="summary?.total" class="ad-line success" aria-hidden="true">
      <i :style="{ width: 100 * (summary.helpful ?? 0) / summary.total + '%' }"></i>
    </div>
  </section>
  <section v-if="source === 'pages'" class="ad-box">
    <div class="ad-box-head"><h3>Results by page</h3></div>
    <AdminRecords title="Wiki pages" :headings="['Page', ...columns, 'Latest']" :rows="pageRows"
      :sort-by="3" empty="No page feedback yet." />
  </section>
  <template v-else>
    <section class="ad-box">
      <div class="ad-box-head ad-split">
        <h3>Setup Doctor results</h3>
        <select v-model="category" class="tool-input" aria-label="Group results by">
          <option value="bySymptom">By symptom</option><option value="byPlatform">By platform</option><option value="byArea">By area</option>
        </select>
      </div>
      <AdminRecords :key="category" :title="categoryLabel + 's'" :headings="[categoryLabel, ...columns]" :rows="doctorRows"
        :sort-by="3" empty="No Setup Doctor feedback yet." />
    </section>
    <section class="ad-box">
      <div class="ad-box-head ad-split">
        <h3>Recent diagnoses</h3>
        <label class="tool-group"><input v-model="needsWork" type="checkbox" /> Needs work only</label>
      </div>
      <div v-if="recent.length" class="responses">
        <details v-for="(record, i) of recent" :key="[record.at || i, record.symptom?.id, record.platform?.id, record.helpful].join(':')">
          <summary>
            <span class="ad-pill" :class="record.helpful ? 'success' : 'warning'">{{ record.helpful ? 'Helpful' : 'Needs work' }}</span>
            <strong>{{ record.symptom?.label || 'Unknown symptom' }}</strong>
            <span class="muted">{{ record.platform?.label || 'Unknown platform' }}</span>
            <time class="ad-foot" :datetime="record.at || undefined">{{ formatDate(record.at, true) }}</time>
            <ChevronDown :size="17" />
          </summary>
          <div class="ad-grid">
            <dl class="ad-facts">
              <div><dt>Area</dt><dd>{{ record.area?.label || '—' }}</dd></div>
              <div><dt>Page</dt><dd>{{ record.page || '—' }}</dd></div>
              <div v-for="(answer, n) in record.answers" :key="n">
                <dt>{{ answer.label || answer.id }}</dt><dd>{{ answer.value || '—' }}</dd>
              </div>
            </dl>
            <div class="diagnoses">
              <h4>Diagnoses shown</h4>
              <ol v-if="record.results?.length"><li v-for="(item, n) in record.results" :key="n">{{ item.label || item.id }}</li></ol>
              <p v-else class="ad-foot">No diagnoses recorded.</p>
            </div>
          </div>
        </details>
      </div>
      <p v-else class="ad-empty">No matching diagnoses.</p>
    </section>
  </template>
</template>
<style scoped>
.summary { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px; }
.summary span { display: flex; align-items: center; gap: 7px; color: var(--dim); font-size: 13px; }
.summary strong { display: block; font-size: 26px; letter-spacing: -.042em; font-weight: 630; margin-top: 5px; }
.rating .ad-line { margin-top: 18px; background: color-mix(in srgb, var(--tool-warning) 32%, var(--soft)); }
.rating .ad-line i { opacity: .84; }
select { width: auto; }
.responses { padding: 0 var(--pad) 8px; }
details { border-top: 1px solid var(--hairline); }
summary {
  cursor: pointer; display: grid; font-size: 13px; align-items: center; gap: 15px;
  grid-template-columns: 102px 1.7fr 1fr 170px auto; padding: 15px 0;
}
summary:hover { color: var(--accent); }
summary::-webkit-details-marker { display: none; }
summary .ad-pill { width: fit-content; }
details[open] summary svg { transform: rotate(180deg); }
.responses .ad-grid { margin-bottom: 15px; background: var(--soft); border-radius: 9px; }
.responses .ad-facts > div { border-color: var(--rule); }
.responses .ad-facts > div:first-child { border-top: none; }
.diagnoses { padding: 12px var(--pad); }
.diagnoses ol { list-style: decimal; margin-top: 6px; padding-left: 18px; font-size: 13px; }
.diagnoses li + li { margin-top: 5px; }
@container admin (max-width: 860px) {
  summary { grid-template-columns: 1fr 1fr auto; gap: 6px 12px; }
  summary strong { grid-row: 2; grid-column: 1 / -1; }
  summary time { grid-row: 3; grid-column: 1 / -1; }
}
@container admin (max-width: 640px) {
  .summary { grid-template-columns: 1fr 1fr; }
  .summary strong { font-size: 22px; }
}
</style>
