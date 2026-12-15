<script setup lang="ts">
import { computed, nextTick, onActivated, onDeactivated, onUnmounted, ref } from 'vue'
import { Check, CircleAlert, Download, List, Plus, Redo2, Undo2, Upload } from '@lucide/vue'
import { cloneBadge, cloneGroup, type BadgeDocument, type BadgeGroup, type BadgeIssue, type EditorBadge } from './badgeEditorUtils'
import {
  arrangeMatches, availableId, blankBadge, categoryMap, MAX_BADGES, MAX_GROUPS, samples, type PreviewMode
} from './badges/model'
import { useBadgeSet } from './badges/useBadgeSet'
import { useMatches } from './badges/useMatches'
import BadgePreview from './badges/BadgePreview.vue'
import BadgeLibrary from './badges/BadgeLibrary.vue'
import BadgeInspector from './badges/BadgeInspector.vue'
import Modal from './badges/Modal.vue'
import GroupsDialog from './badges/GroupsDialog.vue'
import AddDialog from './badges/AddDialog.vue'
import ImportDialog from './badges/ImportDialog.vue'
import ExportDialog from './badges/ExportDialog.vue'
import TestDialog from './badges/TestDialog.vue'
import './badges/studio.css'

const { doc, index, badge, groups, issues, errors, json, past, future, status, message, announce, select, change, travel } = useBadgeSet()
const title = ref(samples[0].text)
const mode = ref<PreviewMode>('apps')
const lastTests = ref('')
const allowUrl = ref('')
const heading = ref<HTMLElement>()
const library = ref<InstanceType<typeof BadgeLibrary>>()
const inspector = ref<InstanceType<typeof BadgeInspector>>()
const revision = ref(0)
type Dialog = 'groups' | 'library' | 'add' | 'import' | 'export' | 'test'
const dialog = ref<Dialog | null>(null)
const targetGroup = ref('')
const { rows, pending, error, retry } = useMatches(
  () => doc.value.filters.map(item => item.isEnabled ? item.pattern : ''),
  () => [title.value]
)
const preview = computed(() => arrangeMatches(doc.value.filters, rows.value[0] || [], mode.value))
const fields = computed(() => issues.value.filter(item => item.badgeIndex === index.value))
const libraryProps = computed(() => ({
  filters: doc.value.filters, names: groups.value, index: index.value, status: preview.value.status, issues: issues.value
}))
const actions = { select: choose, add: startAdd, move, toggle, groups: () => { dialog.value = 'groups' as const } }

function close() { dialog.value = null }
function choose(next: number, keyboard = false) {
  select(next)
  if (dialog.value === 'library') close()
  reveal(keyboard ? 'name' : undefined)
}
function reveal(field?: string) {
  nextTick(() => {
    library.value?.reveal()
    if (field) inspector.value?.focus(field)
  })
}
function update(patch: Partial<EditorBadge>, field = '') {
  if (!badge.value) return
  change(() => Object.assign(badge.value, patch), field && index.value + ':' + field)
}
function toggle(indices: number[], enabled: boolean) {
  change(() => { for (const i of indices) doc.value.filters[i].isEnabled = enabled })
  if (indices.length > 1) announce(indices.length + ' badges ' + (enabled ? 'enabled' : 'disabled'))
}
function startAdd(group = '') {
  targetGroup.value = group
  dialog.value = 'add'
}
function add(items: EditorBadge[]) {
  const size = doc.value.filters.length
  if (size + (items.length || 1) > MAX_BADGES) {
    close()
    announce('A set can hold up to 1,500 badges.')
    return
  }
  const ids = new Set(doc.value.filters.map(b => b.id.trim()))
  const insertAt = Math.min(index.value + 1, size)
  const groupId = targetGroup.value || badge.value?.groupId || groups.value.keys().next().value || ''
  const color = doc.value.groups.find(group => group.id === groupId)?.color
  const created = items.length
    ? items.map(item => ({ ...cloneBadge(item), id: availableId(item.id, ids) }))
    : [blankBadge(availableId('custom', ids), groupId, color || undefined)]
  change(() => {
    const existing = new Set(doc.value.groups.map(group => group.id))
    for (const item of created) {
      const group = categoryMap.get(item.groupId)
      if (group && !existing.has(group.id) && doc.value.groups.length < MAX_GROUPS) {
        doc.value.groups.push(cloneGroup(group))
        existing.add(group.id)
      }
    }
    doc.value.filters.splice(insertAt, 0, ...created)
    select(insertAt)
  })
  close()
  library.value?.clear()
  reveal(items.length ? undefined : 'name')
  announce(items.length > 1 ? items.length + ' badges added' : 'Badge added')
}
function duplicate() {
  const source = badge.value
  if (!source || doc.value.filters.length >= MAX_BADGES) return announce('A set can hold up to 1,500 badges.')
  const copy = cloneBadge(source)
  copy.id = availableId((copy.id || 'badge') + '-copy', new Set(doc.value.filters.map(item => item.id)))
  copy.name = (copy.name || 'Badge') + ' copy'
  change(() => {
    doc.value.filters.splice(index.value + 1, 0, copy)
    select(index.value + 1)
  })
  reveal('name')
  announce('Badge duplicated')
}
function remove() {
  change(() => {
    doc.value.filters.splice(index.value, 1)
    select(index.value)
  })
  revision.value++
  reveal()
  announce('Badge removed')
}
function move(from: number, to: number) {
  const filters = doc.value.filters
  if (from === to || !filters[from] || !filters[to]) return
  change(() => {
    const [item] = filters.splice(from, 1)
    filters.splice(to, 0, item)
    select(to)
  })
  reveal()
  announce('Moved to priority ' + (to + 1))
}
function applyGroups(next: BadgeGroup[], ids: Map<string, string>) {
  change(() => {
    doc.value.groups = next
    for (const item of doc.value.filters) item.groupId = ids.get(item.groupId) ?? item.groupId
  })
  close()
  library.value?.clear()
  reveal()
  announce('Groups updated')
}
function load(next: BadgeDocument, first: number) {
  change(() => {
    doc.value = next
    select(first)
  })
  close()
  revision.value++
  library.value?.clear()
  allowUrl.value = ''
  reveal()
  announce('Badge set imported')
}
function useTest(value: string, previewMode: PreviewMode, tests: string, i?: number) {
  title.value = value
  mode.value = previewMode
  lastTests.value = tests
  close()
  if (typeof i === 'number') choose(i)
}
function fix(issue: BadgeIssue) {
  close()
  if (!doc.value.filters[issue.badgeIndex]) return
  choose(issue.badgeIndex)
  reveal(issue.field)
}
function undo(back: boolean) {
  travel(back)
  revision.value++
  reveal()
}
function shortcuts(event: KeyboardEvent) {
  if (dialog.value || !(event.metaKey || event.ctrlKey) || event.altKey || event.defaultPrevented) return
  if (event.target instanceof HTMLElement && (event.target.isContentEditable || event.target.matches('input, textarea, select'))) return
  const key = event.key.toLowerCase()
  if (key !== 'z' && key !== 'y') return
  event.preventDefault()
  undo(key === 'z' && !event.shiftKey)
}
onActivated(() => {
  window.addEventListener('keydown', shortcuts)
  heading.value?.focus({ preventScroll: true })
})
onDeactivated(() => {
  close()
  window.removeEventListener('keydown', shortcuts)
})
onUnmounted(() => window.removeEventListener('keydown', shortcuts))
</script>

<template>
  <div class="wiki-tool not-prose badge-workbench">
    <header class="be-row be-head">
      <h1 ref="heading" tabindex="-1">Badge Editor</h1>
      <span class="be-row be-muted saved" role="status">
        <Check v-if="status === 'saved' || status === 'ready'" :size="14" /> {{ status === 'ready' ? 'Autosave on' : status === 'saved' ? 'Saved locally' : status === 'saving' ? 'Saving…' : 'Not saved' }}
      </span>
      <div class="be-row history">
        <button type="button" class="be-icon" title="Undo" aria-label="Undo" :disabled="!past.length" @click="undo(true)"><Undo2 :size="17" /></button>
        <button type="button" class="be-icon" title="Redo" aria-label="Redo" :disabled="!future.length" @click="undo(false)"><Redo2 :size="17" /></button>
        <span class="be-divider" />
      </div>
      <div class="be-row file-actions">
        <button type="button" class="be-button" aria-label="Import JSON" title="Import JSON" @click="dialog = 'import'">
          <Upload :size="16" /><span>Import</span>
        </button>
        <button type="button" class="be-button be-primary" title="Export JSON" @click="dialog = 'export'">
          <Download :size="16" /> <span>Export<span class="be-format"> JSON</span></span>
        </button>
      </div>
    </header>
    <p v-if="status === 'conflict'" role="alert" class="be-warn">
      Another tab changed your draft. Autosave is paused here.
      <button type="button" class="be-link" @click="dialog = 'export'">Export this copy</button> before reloading.
    </p>
    <p v-else-if="status === 'unavailable' || status === 'recovery'" role="alert" class="be-warn">
      {{ status === 'recovery' ? 'Your previous draft could not be opened and has not been overwritten.' : 'Local saving is unavailable.' }}
      Export a copy before leaving.
    </p>
    <button v-if="errors.length" type="button" class="be-row be-error be-review" @click="dialog = 'export'">
      <CircleAlert :size="16" /> {{ errors.length }} {{ errors.length === 1 ? 'error' : 'errors' }} to fix before export. Review
    </button>

    <BadgePreview :filters="doc.filters" :index="index" :title="title" :mode="mode" :shown="preview.shown"
      :match="rows[0]?.[index]" :pending="pending" :error="error" :allow-url="allowUrl" @select="choose" @title="title = $event"
      @test="dialog = 'test'" @retry="retry" />

    <div class="be-row be-between be-mobile">
      <button type="button" class="be-button" @click="dialog = 'library'">
        <List :size="16" /> Badges <span class="be-count">{{ doc.filters.length }}</span>
      </button>
      <button type="button" class="be-button" aria-label="Add badge" @click="startAdd()"><Plus :size="16" /> Add badge</button>
    </div>

    <div class="be-layout">
      <button v-if="badge" type="button" class="be-skip be-link" @click="inspector?.focus('name')">
        Skip to badge editor
      </button>
      <BadgeLibrary ref="library" v-bind="libraryProps" v-on="actions" class="be-panel desktop" />
      <BadgeInspector v-if="badge" :key="revision" ref="inspector" class="be-panel" :badge="badge" :index="index" :total="doc.filters.length"
        :names="groups" :issues="fields" :pending="pending" :error="error" :status="preview.status[index]"
        :match="rows[0]?.[index]" :allow-url="allowUrl" @update="update" @groups="dialog = 'groups'" @test="dialog = 'test'"
        @duplicate="duplicate" @remove="remove" @move="move" @allow="allowUrl = $event" />
      <div v-else class="be-panel be-empty">
        <h2>Start a new set</h2>
        <p class="be-muted">Pick a ready-made rule or create your own.</p>
        <div class="be-row">
          <button type="button" class="be-button" @click="dialog = 'import'">Import</button>
          <button type="button" class="be-button be-primary" @click="startAdd()">Add badge</button>
        </div>
      </div>
    </div>
    <div v-if="message && !dialog" role="status" class="be-row be-toast">
      <Check :size="16" /> {{ message }}
      <button v-if="past.length && !message.startsWith('Change ') && message !== 'Restored local draft'" type="button" @click="undo(true)">Undo</button>
    </div>
    <Modal v-if="dialog === 'library'" title="Badge library" @close="close">
      <BadgeLibrary v-bind="libraryProps" v-on="actions" compact />
    </Modal>
    <AddDialog v-else-if="dialog === 'add'" :filters="doc.filters" @close="close" @add="add" />
    <GroupsDialog v-else-if="dialog === 'groups'" :doc="doc" @close="close" @apply="applyGroups" />
    <ImportDialog v-else-if="dialog === 'import'" :doc="doc" @close="close" @apply="load" />
    <ExportDialog v-else-if="dialog === 'export'" :json="json" :issues="issues" :filters="doc.filters" :groups="doc.groups.length" @close="close" @edit="fix" />
    <TestDialog v-else-if="dialog === 'test'" :filters="doc.filters" :stream="title" :mode="mode" :previous="lastTests" @close="close" @use="useTest" />
  </div>
</template>
