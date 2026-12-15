<script setup lang="ts">
import { computed, ref } from 'vue'
import { ArrowRight, Check, ChevronDown } from '@lucide/vue'
import { type EditorBadge } from '../badgeEditorUtils'
import { arrangeMatches, MAX_TITLE, MAX_TESTS, reasons, samples, type PreviewMode } from './model'
import { useMatches } from './useMatches'
import BadgeChip from './BadgeChip.vue'
import Modal from './Modal.vue'

const props = defineProps<{ filters: EditorBadge[], stream: string, mode: PreviewMode, previous: string }>()
const emit = defineEmits<{ close: [], use: [title: string, mode: PreviewMode, previous: string, index?: number] }>()
const list = ref(props.previous || [...new Set([props.stream, ...samples.slice(0, 3).map(s => s.text)])].join('\n'))
const mode = ref(props.mode)
const titles = computed(() => list.value.split(/\r?\n/).map(s => s.trim()).filter(Boolean))
const invalid = computed(() => {
  if (titles.value.length > MAX_TESTS) return 'Test up to ' + MAX_TESTS + ' titles at a time.'
  if (titles.value.some(title => title.length > MAX_TITLE)) return 'Each title can have up to ' + MAX_TITLE + ' characters.'
  return ''
})
const matches = useMatches(() => props.filters.map(b => b.isEnabled ? b.pattern : ''), () => invalid.value ? [] : titles.value)
const results = computed(() => matches.rows.value.map(row => {
  const { shown, status } = arrangeMatches(props.filters, row, mode.value)
  const hidden = status.flatMap((s, i) => ['priority', 'image', 'limit', 'duplicate', 'invalid'].includes(s) ? [i] : [])
  return { shown, hidden, status }
}))
function use(text: string, index?: number) {
  emit('use', text, mode.value, list.value, index)
}
</script>

<template>
  <Modal title="Test streams" @close="emit('close')">
    <div class="be-stack">
      <div class="be-segment" role="group" aria-label="Preview mode">
        <button type="button" :aria-pressed="mode === 'apps'" @click="mode = 'apps'">App preview</button>
        <button type="button" :aria-pressed="mode === 'groups'" @click="mode = 'groups'">One per group</button>
      </div>
      <p class="be-muted">
        {{ mode === 'apps' ? 'Show the first nine distinct images in priority order.' : 'Only the first match in each group can appear.' }}
        Select a result to use it in the editor.
      </p>
      <div class="be-stack entry">
        <div class="be-row be-between">
          <label for="be-tests" class="be-label">One title per line</label>
          <button type="button" class="be-link" @click="list = samples.map(s => s.text).join('\n')">Load examples</button>
        </div>
        <textarea id="be-tests" v-model="list" class="be-input be-mono" rows="4" spellcheck="false" :maxlength="(MAX_TITLE+1)*MAX_TESTS" />
      </div>
      <p v-if="invalid" role="alert" class="be-error">{{ invalid }}</p>
      <p v-else-if="matches.error.value" role="alert" class="be-warn">
        {{ matches.error.value }} <button type="button" class="be-link" @click="matches.retry">Try again</button>
      </p>
      <p v-else-if="matches.pending.value" class="be-muted" role="status">Testing titles…</p>
      <p v-else-if="!titles.length || !filters.length" class="be-muted">Add at least one badge and title to test.</p>
      <template v-else>
        <div v-for="(row, i) in results" :key="i" class="test-result">
          <button type="button" class="be-row be-between sample be-mono" :aria-label="'Use test title ' + (i + 1) + ': ' + titles[i]" @click="use(titles[i])">
            <span>{{ titles[i] }}</span><ArrowRight :size="15" />
          </button>
          <div class="strip">
            <button type="button" v-for="j in row.shown" :key="j" :aria-label="'Edit ' + filters[j].name + ' in title ' + (i+1)" @click="use(titles[i], j)">
              <BadgeChip :badge="filters[j]" local />
            </button>
            <span v-if="!row.shown.length">No visible badges</span>
          </div>
          <details v-if="row.hidden.length" class="be-fold">
            <summary>{{ row.hidden.length }} hidden or invalid <ChevronDown :size="15" /></summary>
            <button v-for="j in row.hidden" :key="j" type="button" class="be-link" @click="use(titles[i], j)">
              {{ filters[j].name || 'Untitled badge' }}: {{ reasons[row.status[j]] }}
            </button>
          </details>
        </div>
        <p class="be-muted">Comparisons use text labels. Your test titles stay in this tab.</p>
      </template>
    </div>
    <template #footer>
      <button type="button" class="be-button" @click="emit('close')">Cancel</button>
      <button type="button" class="be-button be-primary" :disabled="Boolean(invalid) || !titles.length" @click="use(titles[0])"><Check :size="16" /> Use first title</button>
    </template>
  </Modal>
</template>

<style scoped>
.entry.be-stack { gap: 7px; }
.test-result { overflow: hidden; border: 1px solid var(--be-line); border-radius: 9px; }
.sample { text-align: left; width: 100%; padding: 11px 12px; }
.sample:hover { color: var(--color-fd-primary); background: var(--color-fd-accent); }
.sample:focus-visible { outline-offset: -2px; }
.strip { display: flex; flex-wrap: wrap; gap: 8px; padding: 11px 12px; color: white; background: #161423; font-size: 13px; }
.strip button { display: flex; border-radius: 7px; max-width: 100%; }
.strip button:hover { outline: 1px solid white; outline-offset: 2px; }
.test-result .be-fold { padding: 0 12px; }
.test-result .be-link { display: block; text-align: left; margin-bottom: 9px; }
</style>
