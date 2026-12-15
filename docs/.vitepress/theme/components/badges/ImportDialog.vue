<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef } from 'vue'
import { FileJson, Upload } from '@lucide/vue'
import type { BadgeDocument } from '../badgeEditorUtils'
import { IMAGE_ROOT, MAX_BYTES, mergeSets, readSet, starterSet } from './model'
import Modal from './Modal.vue'

const props = defineProps<{ doc: BadgeDocument }>()
const emit = defineEmits<{ close: [], apply: [doc: BadgeDocument, index: number] }>()
const source = ref('File')
const strategy = ref<'replace' | 'append'>('replace')
const text = ref('')
const url = ref('')
const file = ref<HTMLInputElement>()
const busy = ref(false)
const dragging = ref(false)
const error = ref('')
const ready = shallowRef<BadgeDocument>()
const filename = ref('')
const merged = computed(() => {
  if (!ready.value || strategy.value !== 'append') return null
  try {
    return mergeSets(props.doc, ready.value)
  } catch (reason) { return reason instanceof Error ? reason.message : 'These sets could not be combined.' }
})
let request: AbortController | undefined
let task = 0

function reset(tab: string) {
  ++task
  request?.abort()
  error.value = ''
  filename.value = ''
  source.value = tab
  busy.value = false
  ready.value = tab === 'Starter' ? starterSet() : undefined
}

function review(payload: string, name: string) {
  error.value = ''
  try {
    const incoming = readSet(payload)
    ready.value = incoming
    filename.value = name
  } catch (reason) {
    error.value = reason instanceof SyntaxError
      ? 'This isn’t valid JSON. Check your quotes, commas and brackets.'
      : reason instanceof Error ? reason.message : 'Could not read the file.'
  }
}

async function openFile(input?: File) {
  dragging.value = false
  if (!input || busy.value) return
  const job = ++task
  busy.value = true
  try {
    if (input.size > MAX_BYTES) throw new Error('Choose a JSON file smaller than 2 MB.')
    const raw = await input.text()
    if (job === task) review(raw, input.name)
  } catch (reason) {
    if (job === task) error.value = reason instanceof Error ? reason.message : 'Could not read the file.'
  } finally {
    if (job === task) busy.value = false
    if (file.value) file.value.value = ''
  }
}

async function loadUrl() {
  error.value = ''
  const job = ++task
  const controller = new AbortController()
  request = controller
  busy.value = true
  const timer = setTimeout(() => controller.abort(), 12000)
  try {
    let sourceUrl: URL
    try { sourceUrl = new URL(url.value.trim()) } catch { throw new Error('Enter a complete raw HTTPS URL.') }
    if (sourceUrl.protocol !== 'https:' || sourceUrl.username || sourceUrl.password) throw new Error('Use an HTTPS link without credentials.')
    if (sourceUrl.hostname === 'github.com') throw new Error('Use the raw.githubusercontent.com URL, not a GitHub file page.')
    const response = await fetch(sourceUrl, {
      signal: controller.signal, credentials: 'omit', referrerPolicy: 'no-referrer', headers: { Accept: 'application/json' }
    })
    if (!response.ok) throw new Error('The server returned HTTP ' + response.status + '.')
    if (!response.body) throw new Error('The response was empty.')
    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    let raw = ''
    let size = 0
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > MAX_BYTES) {
        void reader.cancel()
        throw new Error('Choose a JSON file smaller than 2 MB.')
      }
      raw += decoder.decode(value, { stream: true })
    }
    if (job === task) review(raw + decoder.decode(), sourceUrl.hostname)
  } catch (reason) {
    if (job !== task) return
    error.value = controller.signal.aborted
      ? 'The request timed out. Try importing a file instead.'
      : reason instanceof TypeError ? 'This URL is blocked or unavailable. Download the JSON and open it in File instead.'
      : reason instanceof Error ? reason.message : 'Could not read the URL.'
  } finally {
    clearTimeout(timer)
    if (job === task) busy.value = false
  }
}

function apply() {
  if (!ready.value) return
  if (strategy.value === 'replace') emit('apply', ready.value, 0)
  else if (merged.value && typeof merged.value !== 'string') emit('apply', merged.value.result, props.doc.filters.length)
}
onBeforeUnmount(() => { ++task; request?.abort() })
</script>

<template>
  <Modal title="Import badges" @close="emit('close')">
    <div class="be-stack">
      <div class="be-segment sources" role="group" aria-label="Import source">
        <button v-for="tab in ['File', 'Paste JSON', 'URL', 'Starter']" :key="tab" type="button" :aria-pressed="source === tab" @click="reset(tab)">{{ tab }}</button>
      </div>
      <template v-if="ready">
        <div class="review">
          <div class="be-row">
            <FileJson :size="18" />
            <strong>{{ filename || 'Starter set' }}</strong>
            <button type="button" v-if="source !== 'Starter'" class="be-link" @click="reset(source)">Change</button>
          </div>
          <p>{{ ready.filters.length }} {{ ready.filters.length === 1 ? 'badge' : 'badges' }} · {{ ready.groups.length }} {{ ready.groups.length === 1 ? 'group' : 'groups' }}</p>
          <p v-if="!ready.filters.length" class="be-warn">This file has no badges. Replacing will clear the current list.</p>
          <span v-else class="be-muted">{{ ready.filters.slice(0, 5).map(b => b.name || b.id || 'Untitled').join(', ') }}{{ ready.filters.length > 5 ? '…' : '' }}</span>
        </div>
        <div class="be-stack choices">
          <label><input v-model="strategy" type="radio" value="replace" /> Replace my current set</label>
          <label><input v-model="strategy" type="radio" value="append" /> Add to my current set</label>
        </div>
        <p v-if="strategy === 'replace'" class="be-muted">
          Replaces {{ doc.filters.length }} badges and their groups. You can undo this until you reload or leave the tools page.
        </p>
        <p v-else-if="typeof merged === 'string'" role="alert" class="be-error">{{ merged }}</p>
        <p v-else-if="merged" class="be-muted">
          {{ merged.result.filters.length }} badges after import. {{ merged.renamed }} IDs will change.
          {{ merged.reused }} existing groups will be reused. Your current set’s metadata takes priority.
        </p>
      </template>
      <template v-else-if="source === 'File'">
        <button type="button" class="drop" :disabled="busy" :class="{ dragging }" @click="file?.click()" @dragover.prevent="dragging = true"
          @dragleave.prevent="dragging = false" @drop.prevent="openFile($event.dataTransfer?.files[0])">
          <Upload :size="24" /><strong>Choose a JSON file</strong>
          <span class="be-muted">or drop it here · up to 2 MB</span>
        </button>
        <input ref="file" type="file" accept=".json,application/json" hidden @change="openFile(($event.target as HTMLInputElement).files?.[0])" />
      </template>
      <template v-else-if="source === 'Paste JSON'">
        <label class="be-field">
          Paste JSON
          <textarea v-model="text" class="be-input be-mono" spellcheck="false" rows="8" placeholder='{ "filters": [ … ], "groups": [ … ] }' />
        </label>
        <button type="button" class="be-button be-primary" :disabled="!text.trim()" @click="review(text, 'Pasted JSON')">Review JSON</button>
      </template>
      <template v-else-if="source === 'URL'">
        <label class="be-field">
          Raw JSON URL
          <input v-model="url" class="be-input" type="url" placeholder="https://…" spellcheck="false" autocomplete="off" :disabled="busy" @keyup.enter="!busy && loadUrl()" />
        </label>
        <p class="be-muted">Use a public HTTPS link. Your browser contacts the host when you load it. Some hosts or local previews block remote imports.</p>
        <div class="be-row be-between">
          <button type="button" class="be-link" :disabled="busy" @click="url = IMAGE_ROOT + 'NardBadges.json'">Use NardBadges URL</button>
          <button type="button" class="be-button be-primary" :disabled="!url.trim() || busy" @click="loadUrl">{{ busy ? 'Loading…' : 'Load URL' }}</button>
        </div>
      </template>
      <p v-if="error" role="alert" class="be-error">{{ error }}</p>
    </div>
    <template v-if="ready" #footer>
      <button type="button" class="be-button" @click="emit('close')">Cancel</button>
      <button type="button" class="be-button be-primary" :disabled="typeof merged === 'string'" @click="apply">
        {{ strategy === 'replace' ? 'Replace set' : 'Add badges' }}
      </button>
    </template>
  </Modal>
</template>

<style scoped>
.sources { display: flex; width: 100%; }
.sources button { flex: 1 1 auto; }
.drop, .review { display: grid; gap: 7px; background: var(--color-fd-secondary); border: 1px solid var(--be-line); padding: 18px; border-radius: 10px; }
.review .be-link { margin-left: auto; }
.drop { justify-items: center; padding: 36px 12px; border-style: dashed; border-color: var(--color-fd-muted-foreground); }
.drop:hover, .drop.dragging { background: var(--color-fd-accent); border-color: var(--color-fd-primary); }
.drop svg { color: var(--color-fd-primary); margin-bottom: 5px; }
.be-stack.choices { gap: 8px; }
.choices label { display: flex; gap: 8px; align-items: center; min-height: 28px; cursor: pointer; }
@media (max-width: 425px) {
  .sources button { padding-inline: 5px; font-size: 12px; }
}
</style>
