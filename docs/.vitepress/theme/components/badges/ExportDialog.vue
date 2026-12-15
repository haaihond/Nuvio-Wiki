<script setup lang="ts">
import { computed, ref } from 'vue'
import { withBase } from 'vitepress'
import { ArrowUpRight, Check, ChevronDown, ChevronRight, CircleAlert, CircleCheck, Copy, Download } from '@lucide/vue'
import type { BadgeIssue, EditorBadge } from '../badgeEditorUtils'
import Modal from './Modal.vue'
import { fits } from './model'

const props = defineProps<{ json: string, issues: BadgeIssue[], filters: EditorBadge[], groups: number }>()
const emit = defineEmits<{ close: [], edit: [issue: BadgeIssue] }>()
const errors = computed(() => props.issues.filter(issue => issue.severity === 'error'))
const warnings = computed(() => props.issues.filter(issue => issue.severity === 'warning'))
const summary = computed(() => {
  const known = new Map<string, { first: BadgeIssue, count: number }>()
  for (const issue of warnings.value) {
    const key = issue.field + issue.message
    const others = known.get(key)
    if (others) others.count++
    else known.set(key, { first: issue, count: 1 })
  }
  return [...known.values()]
})
const copied = ref(false)
const info = ref('')
const preview = ref<HTMLDetailsElement>()
const area = ref<HTMLTextAreaElement>()

async function copy() {
  if (errors.value.length) return
  try {
    await navigator.clipboard.writeText(props.json)
    copied.value = true
    info.value = 'Copied badge JSON.'
  } catch {
    if (preview.value) preview.value.open = true
    area.value?.focus()
    area.value?.select()
    info.value = 'Copy the selected JSON manually or download the file.'
  }
}
function download() {
  const filename = errors.value.length ? 'nuvio-badges-draft.json' : 'nuvio-badges.json'
  const url = URL.createObjectURL(new Blob([props.json], { type: 'application/json' }))
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
  info.value = 'Download requested: ' + filename
}
</script>

<template>
  <Modal title="Export badges" @close="emit('close')">
    <div class="be-stack">
      <p v-if="!fits(json)" role="alert" class="be-warn">
        This file is over 2 MB. You can save the JSON, but to reopen it here, reduce the set or undo your last change first.
      </p>
      <div class="be-row">
        <CircleAlert v-if="errors.length" class="be-error" :size="22" />
        <CircleCheck v-else class="be-ok" :size="22" />
        <div>
          <strong>{{ errors.length ? 'Fix ' + errors.length + (errors.length === 1 ? ' error' : ' errors') + ' before export' : 'nuvio-badges.json' }}</strong>
          <p class="be-muted">{{ filters.length }} badges · {{ filters.filter(b => b.isEnabled).length }} enabled · {{ groups }} groups</p>
        </div>
      </div>
      <div v-if="errors.length" class="issue-list">
        <button v-for="(issue, i) of errors" :key="i" type="button" @click="emit('edit', issue)">
          <span><strong>{{ filters[issue.badgeIndex]?.name || 'Untitled badge' }}:</strong> {{ issue.message }}</span><ChevronRight :size="15" />
        </button>
      </div>
      <details v-if="warnings.length" class="be-fold" :open="warnings.length <= 3">
        <summary class="be-warn">{{ warnings.length }} {{ warnings.length === 1 ? 'warning' : 'warnings' }} · optional fixes <ChevronDown :size="16" /></summary>
        <div class="issue-list">
          <template v-for="{first, count} of summary" :key="first.message + first.field">
            <button v-if="filters[first.badgeIndex]" type="button" @click="emit('edit', first)">
              <span><strong>{{ count > 1 ? count + ' badges' : filters[first.badgeIndex].name || 'Untitled badge' }}:</strong> {{ first.message }}</span>
              <ChevronRight :size="16" />
            </button>
            <p v-else class="be-muted">{{ first.message }}</p>
          </template>
        </div>
      </details>
      <details ref="preview" class="be-fold">
        <summary>View JSON <ChevronDown :size="16" /></summary>
        <textarea ref="area" class="be-input be-mono" :value="json" aria-label="Badge JSON" rows="8" readonly spellcheck="false" />
      </details>
      <div class="how">
        <strong>Use this set in Nuvio</strong>
        <p>Host the JSON file at a URL Nuvio can read. Paste the raw link into <strong>Fusion badge URLs</strong> in your stream settings.</p>
        <a :href="withBase('/settings/badges#setting-up-badges')" class="be-row be-link" target="_blank" rel="noopener noreferrer">Setup guide <ArrowUpRight :size="15" /></a>
      </div>
      <span class="be-muted">This editor doesn’t publish anything. Check imported fields and URLs for private information before sharing.</span>
      <p v-if="info" role="status" class="be-muted">{{ info }}</p>
    </div>
    <template #footer>
      <button v-if="errors.length" type="button" class="be-button" @click="download">Save draft</button>
      <button v-else type="button" class="be-button" @click="copy">
        <component :is="copied ? Check : Copy" :size="15" /> {{ copied ? 'Copied' : 'Copy JSON' }}
      </button>
      <button v-if="errors.length" type="button" class="be-button be-primary" @click="emit('edit', errors[0])">Fix first error</button>
      <button v-else type="button" class="be-button be-primary" @click="download"><Download :size="15" /> Download JSON</button>
    </template>
  </Modal>
</template>

<style scoped>
.how { display: grid; gap: 6px; justify-items: start; padding: 15px; border-radius: 10px; background: var(--color-fd-secondary); font-size: 13px; }
.issue-list { display: grid; gap: 5px; max-height: 12rem; overflow: auto; }
.issue-list button { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 9px; font-size: 13px; text-align: left; border-radius: 7px; background: var(--color-fd-secondary); }
.issue-list button:hover { color: var(--color-fd-primary); }
@media (max-width: 408px) { .be-button { font-size: 12px; padding-inline: 7px; gap: 4px; } }
</style>
