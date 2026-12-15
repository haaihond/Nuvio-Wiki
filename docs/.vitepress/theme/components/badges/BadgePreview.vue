<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { Check, ChevronLeft, ChevronRight, FlaskConical, Pencil, RotateCw } from '@lucide/vue'
import type { EditorBadge, PatternTestResult } from '../badgeEditorUtils'
import { MAX_TITLE, samples, type PreviewMode } from './model'
import BadgeChip from './BadgeChip.vue'

const props = defineProps<{
  filters: EditorBadge[]
  index: number
  title: string
  shown: number[]
  mode: PreviewMode
  match?: PatternTestResult
  pending: boolean
  error: string
  allowUrl: string
}>()
const emit = defineEmits<{ select: [index: number], test: [], title: [value: string], retry: [] }>()
const editing = ref(false)
const entry = ref<HTMLTextAreaElement>()
const titleButton = ref<HTMLButtonElement>()
const sample = computed(() => samples.findIndex(s => s.text === props.title))
const highlight = computed(() => {
  if (!props.match?.match) return { before: props.title, match: '', after: '' }
  const pos = props.match.offset ?? props.title.indexOf(props.match.match)
  if (pos === -1) return { before: props.title, match: '', after: '' }
  return { before: props.title.slice(0, pos), match: props.match.match, after: props.title.slice(pos + props.match.match.length) }
})
let original = ''
function edit() {
  original = props.title
  editing.value = true
  nextTick(() => { entry.value?.focus(); entry.value?.select() })
}
function close(revert = false) {
  if (revert) emit('title', original)
  editing.value = false
  nextTick(() => titleButton.value?.focus({ preventScroll: true }))
}
function step(n: number) {
  const pos = sample.value === -1 ? (n > 0 ? 0 : samples.length - 1) : (sample.value + n + samples.length) % samples.length
  editing.value = false
  emit('title', samples[pos].text)
}
</script>

<template>
  <section class="be-stream" aria-label="Live preview">
    <header>
      <div class="status">
        <span class="dot" :class="{ busy: pending, warn: error }"></span>{{ mode === 'groups' ? 'Group preview' : 'Live preview' }}
      </div>
      <div class="be-row actions">
        <button type="button" class="translucent" aria-label="Test streams" @click="emit('test')">
          <FlaskConical :size="15" aria-hidden="true" /> Test streams
        </button>
        <div class="translucent steps">
          <button type="button" aria-label="Previous example" title="Previous example" @click="step(-1)"><ChevronLeft :size="17" /></button>
          <button type="button" aria-label="Next example" title="Next example" @click="step(1)"><ChevronRight :size="17" /></button>
        </div>
      </div>
    </header>
    <h2>{{ samples[sample]?.title ?? 'Custom stream' }}</h2>
    <button v-if="!editing" ref="titleButton" type="button" class="file" :aria-label="'Edit test title: ' + (title || 'Enter a stream title or filename')" title="Edit test title" @click="edit">
      <span v-if="title">{{ highlight.before }}<mark v-if="highlight.match">{{ highlight.match }}</mark>{{ highlight.after }}</span>
      <span v-else>Enter a stream title or filename</span>
      <Pencil :size="13" aria-hidden="true" />
    </button>
    <div v-else class="be-row title-edit">
      <textarea ref="entry" :value="title" rows="2" spellcheck="false" :maxlength="MAX_TITLE" aria-label="Test stream title and details"
        @input="emit('title', ($event.target as HTMLTextAreaElement).value)"
        @keydown.enter.exact.prevent="close()" @keydown.esc.prevent.stop="close(true)" />
      <button type="button" class="translucent" aria-label="Done editing title" @click="close()"><Check :size="18" /></button>
    </div>
    <div class="preview-strip" aria-live="polite">
      <span v-if="pending" class="waiting">Checking rules…</span>
      <template v-else-if="error">
        <span>{{ error }}</span>
        <button type="button" class="translucent" @click="emit('retry')"><RotateCw :size="14" /> Retry</button>
      </template>
      <template v-else-if="shown.length">
        <button v-for="i in shown" :key="i" type="button" class="preview-badge" :aria-pressed="i === index"
          :aria-label="'Edit ' + (filters[i].name || filters[i].id || 'badge')" @click="emit('select', i)">
          <BadgeChip :badge="filters[i]" :allow-url="allowUrl" />
        </button>
      </template>
      <span v-else-if="!filters.length">Add your first badge to see it here.</span>
      <span v-else>No badges to show. Try another title or check your rules.</span>
    </div>
  </section>
</template>

<style scoped>
.be-stream {
  position: relative; isolation: isolate; overflow: hidden;
  color: #fff; background: #161423; border-radius: 14px; padding: 18px 24px 23px;
}
.be-stream::before {
  content: ''; position: absolute; inset: 0; z-index: -1;
  background: linear-gradient(90deg, #15131f 0%, #161423 35%, transparent 76%),
    url(./aurora.svg) right center / auto 100% no-repeat;
}
.be-stream header, .be-stream .status, .translucent, .steps button, .file, .preview-strip { display: flex; align-items: center; }
.be-stream header { justify-content: space-between; gap: 12px; margin-bottom: 5px; }
.be-stream .status { gap: 9px; color: #e4e0f0; font-size: 13px; font-weight: 550; }
.be-stream .dot { width: 7px; height: 7px; border-radius: 50%; background: #69e9ae; box-shadow: 0 0 0 4px rgb(75 243 161 / 10%); }
.be-stream .dot.busy { background: #dcc3ff; }
.be-stream .dot.warn { background: #fbbf69; }
.be-stream .actions { gap: 8px; }
.translucent {
  gap: 7px; padding: 6px 12px; min-height: 34px;
  background: rgb(17 13 32 / 65%); border: 1px solid #ffffff36; color: #fff;
  border-radius: 8px; font-weight: 500; font-size: 13px; white-space: nowrap;
  backdrop-filter: blur(10px);
}
.steps { padding: 0; gap: 0; }
.steps button { padding: 0 8px; height: 32px; border-radius: 6px; }
.steps button + button { border-left: 1px solid #ffffff30; border-top-left-radius: 0; border-bottom-left-radius: 0; }
button.translucent:hover, .steps button:hover { background: #19132b; }
.be-stream h2 { font-size: clamp(24px, 3cqi, 30px); color: white; font-weight: 640; letter-spacing: -.04em; line-height: 1.32; }
.file {
  gap: 9px; max-width: 72%; padding: 4px 0; color: #d3cede;
  font: 400 13px/1.5 var(--vp-font-family-mono); text-align: left;
}
.file span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.file mark { background-color: #b593ff45; color: #f2eaff; border-radius: 3px; padding: 1px 2px; }
.file svg { flex: none; }
.file:hover { color: #fff; }
.title-edit { max-width: 72%; margin-top: 6px; }
.title-edit textarea {
  flex: 1; padding: 7px 10px; font: 400 13px/1.4 var(--vp-font-family-mono);
  border: 1px solid #ffffff50; border-radius: 7px; background: #13111de0; resize: vertical;
}
.preview-strip { flex-wrap: wrap; margin-top: 13px; gap: 8px; min-height: 31px; max-width: 78%; font-size: 13px; }
.preview-badge { display: inline-flex; max-width: min(100%, 210px); border-radius: 6px; transition: transform 120ms; }
.preview-badge:hover { transform: translateY(-2px); outline: 1px solid #fff9; outline-offset: 3px; }
.be-stream :focus-visible { outline-color: white; }
@container be (max-width: 830px) {
  .be-stream { padding: 14px 18px 19px; }
  .be-stream::before { background-position: center, right -35px center; }
  
  .file { max-width: 78%; }
  .preview-strip { max-width: 94%; }
}
@container be (max-width: 600px) {
  .be-stream { padding: 12px 14px 16px; }
  .be-stream::before { background: linear-gradient(0deg,#15131ffa 0%,#15131fb8 29%,#15131f05 63%,#15131f10),linear-gradient(90deg,#15131f 0%,#15131f9b 39%,transparent 100%), url(./aurora.svg) right -14px top / auto 155px no-repeat; }
  .be-stream .status { font-size: 12px; gap: 7px; }
  .translucent { font-size: 12px; min-height: 34px; padding: 4px 9px; gap: 5px; }
  .steps { padding: 0; gap: 0; }
  .file { font-size: 12px; width: 100%; max-width: 100%; align-items: center; }
  .file span { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; white-space: pre-wrap; overflow-wrap: anywhere; }
  .title-edit { max-width: none; }
  .title-edit textarea { font-size: 16px; }
  .preview-strip { max-width: 100%; margin-top: 8px; gap: 6px; }
}
@container be (max-width: 365px) {
  .be-stream .actions { gap: 5px; }
  .translucent { padding-inline: 5px; }
  .steps { padding-inline: 0; }
  .steps button { padding-inline: 6px; }
}
@container be (max-width: 308px) {
  .be-stream .actions button.translucent svg { display: none; }
  .be-stream { padding-inline: 11px; }
  .be-stream header { gap: 4px; }
}
@media (prefers-reduced-motion: reduce) { .preview-badge:hover { transform: none; } }
</style>
