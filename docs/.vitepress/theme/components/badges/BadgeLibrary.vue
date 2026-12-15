<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import {
  AudioLines, Captions, Check, ChevronRight, CircleAlert, Clapperboard, Disc3, Film, Folders,
  GripVertical, ListFilter, Monitor, Plus, Search, Speaker, Tag, X
} from '@lucide/vue'
import { androidColorToHex, type BadgeIssue, type EditorBadge } from '../badgeEditorUtils'
import type { MatchState } from './model'

const props = defineProps<{
  filters: EditorBadge[]
  names: Map<string, string>
  index: number
  status: MatchState[]
  issues: BadgeIssue[]
  compact?: boolean
}>()
const emit = defineEmits<{
  select: [index: number, keyboard: boolean]
  toggle: [indices: number[], enabled: boolean]
  add: [group: string]
  groups: []
  move: [from: number, to: number]
}>()
const icons: Record<string, typeof Monitor> = {
  resolution: Monitor, source: Disc3, visual: Film, audio: AudioLines, channels: Speaker, codec: Captions, edition: Clapperboard
}
const query = ref('')
const group = ref<string | null>(null)
const state = ref('all')
const filtering = ref(false)
const list = ref<HTMLOListElement>()
const dragging = ref(-1)
const dropping = ref(-1)
const invalid = computed(() => new Set(props.issues.filter(issue => issue.severity === 'error').map(issue => issue.badgeIndex)))
const enabled = computed(() => props.filters.filter(badge => badge.isEnabled).length)
const activeFilters = computed(() => state.value !== 'all' || group.value !== null)
const rows = computed(() => {
  const needle = query.value.trim().toLowerCase()
  return props.filters.map((badge, i) => ({ badge, i })).filter(({ badge, i }) => {
    if (group.value !== null && badge.groupId !== group.value) return false
    if (state.value === 'active' && !badge.isEnabled) return false
    if (state.value === 'off' && badge.isEnabled) return false
    if (state.value === 'shown' && props.status[i] !== 'visible') return false
    if (state.value === 'errors' && !invalid.value.has(i)) return false
    return !needle || [badge.name, badge.id, badge.pattern, badge.groupId, props.names.get(badge.groupId)]
      .some(value => value?.toLowerCase().includes(needle))
  })
})
const isEnabled = computed(() => rows.value.every(row => row.badge.isEnabled))

function clear() {
  query.value = ''
  group.value = null
  state.value = 'all'
}
function reveal() {
  if (!rows.value.some(row => row.i === props.index)) clear()
  nextTick(() => {
    const parent = list.value
    const item = parent?.querySelector<HTMLElement>('.be-current')
    if (!parent || !item) return
    const top = item.getBoundingClientRect().top - parent.getBoundingClientRect().top
    if (top < 0 || top + item.offsetHeight > parent.clientHeight) {
      parent.scrollTop += top - (parent.clientHeight - item.offsetHeight) / 2
    }
  })
}
function drag(event: DragEvent, index: number) {
  if (!event.dataTransfer) return
  dragging.value = index
  event.dataTransfer.effectAllowed = 'move'
  event.dataTransfer.setData('text/plain', String(index + 1))
}
function cancelDrag() {
  dragging.value = -1
  dropping.value = -1
}
function drop(index: number) {
  if (dragging.value !== -1 && dragging.value !== index) emit('move', dragging.value, index)
  cancelDrag()
}
watch(() => props.index, reveal)
onMounted(reveal)
defineExpose({ reveal, clear })
</script>

<template>
  <section class="be-library" :class="{ 'be-in-modal': compact }" aria-label="Badge list">
    <div class="bar be-stack">
      <div class="be-row be-between">
        <h2 class="be-row">{{ compact ? 'All badges' : 'Badges' }} <span class="be-count">{{ filters.length }}</span></h2>
        <button type="button" class="be-button be-small" aria-label="Add badge" @click="emit('add', group ?? '')">
          <Plus :size="16" /> Add
        </button>
      </div>
      <div class="be-row">
        <label class="search">
          <Search :size="16" aria-hidden="true" />
          <input v-model="query" type="search" class="be-input" aria-label="Search badges" placeholder="Search badges" />
        </label>
        <button type="button" class="be-button be-square" aria-label="Filter badges" title="Filter badges" :aria-expanded="filtering"
          :class="{ 'be-tinted': filtering || activeFilters }" @click="filtering = !filtering"><ListFilter :size="17" /></button>
      </div>
      <div v-if="filtering" class="filters">
        <select v-model="group" class="be-input" aria-label="Filter by group">
          <option :value="null">All groups</option>
          <option v-for="[id, label] in names" :key="id" :value="id">{{ label }}</option>
          <option value="">No group</option>
        </select>
        <select v-model="state" class="be-input" aria-label="Filter by status">
          <option value="all">Any status</option>
          <option value="active">Enabled</option>
          <option value="off">Disabled</option>
          <option value="shown">In preview</option>
          <option value="errors">Errors</option>
        </select>
        <div class="be-row be-between">
          <button type="button" class="be-link" @click="clear">Clear filters</button>
          <button type="button" class="be-link" :disabled="!rows.length"
            @click="emit('toggle', rows.map(row => row.i), !isEnabled)">
            {{ isEnabled ? 'Disable' : 'Enable' }} {{ rows.length }} shown
          </button>
        </div>
      </div>
      <button v-else-if="activeFilters" type="button" class="be-row be-link" @click="clear">
        {{ rows.length }} shown · Clear filters <X :size="14" />
      </button>
    </div>
    <ol v-if="rows.length" ref="list" class="be-list" aria-label="Badges in priority order">
      <li v-for="{ badge, i } in rows" :key="i" :class="{
        'be-current': index === i, disabled: !badge.isEnabled,
        before: dragging > i && dropping === i, after: dragging >= 0 && dragging < i && dropping === i
      }" @dragover.prevent="dropping = i" @drop.prevent="drop(i)">
        <span draggable="true" class="handle" aria-hidden="true" title="Drag to change priority" @dragstart="drag($event, i)" @dragend="cancelDrag">
          <GripVertical :size="15" />
        </span>
        <button type="button" class="pick" :aria-current="index === i ? 'true' : undefined"
          @click="emit('select', i, $event.detail === 0)">
          <span class="symbol" :style="{ '--chip-color': androidColorToHex(badge.borderColor || badge.tagColor) }">
            <component :is="Object.hasOwn(icons, badge.groupId) ? icons[badge.groupId] : Tag" :size="17" aria-hidden="true" />
          </span>
          <span class="caption">
            <strong>{{ badge.name || 'Untitled badge' }}</strong>
            <small>{{ names.get(badge.groupId) || 'No group' }}</small>
          </span>
          <CircleAlert v-if="invalid.has(i)" class="be-error" :size="15" aria-label="Needs attention" />
          <Check v-else-if="status[i] === 'visible'" class="be-ok" :size="15" aria-label="In preview" />
        </button>
        <button role="switch" type="button" class="be-switch" :aria-label="(badge.isEnabled ? 'Disable ' : 'Enable ') + (badge.name || badge.id || 'badge')"
          :aria-checked="badge.isEnabled" @click="emit('toggle', [i], !badge.isEnabled)"><span /></button>
      </li>
    </ol>
    <div v-else class="be-empty">
      <p>{{ filters.length ? 'No badges found.' : 'No badges yet.' }}</p>
      <button v-if="filters.length" type="button" class="be-link" @click="clear">Clear filters</button>
      <button v-else type="button" class="be-link" @click="emit('add', '')">Add a badge</button>
    </div>
    <footer class="be-row be-between">
      <button type="button" class="be-row be-link" @click="emit('groups')"><Folders :size="15" /> Manage groups <ChevronRight :size="14" /></button>
      <span class="be-muted">{{ enabled }} on</span>
    </footer>
  </section>
</template>

<style scoped>
.be-library { min-height: 470px; display: flex; flex-direction: column; min-width: 0; }
.be-library.be-in-modal { height: min(62dvh, 590px); min-height: min(360px, 62dvh); }
.bar.be-stack { padding: 16px; gap: 12px; }
.be-in-modal .bar { padding: 0 0 10px; }
.be-library .search { flex: 1; position: relative; min-width: 0; }
.search svg { position: absolute; top: 50%; left: 10px; transform: translateY(-50%); color: var(--color-fd-muted-foreground); }
.search .be-input { padding-left: 32px; }
.filters { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px 6px; }
.filters .be-row { grid-column: 1 / -1; }
.filters .be-input { padding-inline: 5px; font-size: 13px; text-overflow: ellipsis; }
.be-library .be-list { margin: 0; padding: 0 8px; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; flex: 1; height: 0; list-style: none; }
.be-list li { position: relative; display: flex; align-items: center; gap: 2px; padding: 0 5px; border-radius: 9px; }
.be-list li + li { margin-top: 1px; }
.be-list li:hover { background: var(--color-fd-secondary); }
.be-list .be-current, .be-list .be-current:hover { background: var(--color-fd-accent); }
.be-current strong { color: var(--color-fd-primary); }
.be-list li.before::before, .be-list li.after::after { content: ''; position: absolute; inset: auto 0 0; height: 2px; background: var(--color-fd-primary); }
.be-list li.before::before { inset-block: 0 auto; }
.be-library .handle { display: flex; padding: 8px 0; color: var(--color-fd-muted-foreground); opacity: .48; cursor: grab; }
.handle:hover { opacity: 1; }
.be-library .pick {
  display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; flex: 1;
  gap: 10px; min-width: 0; padding: 6px 4px; text-align: left; border-radius: 7px;
}
.be-library .symbol { display: grid; place-items: center; width: 32px; height: 32px; border-radius: 8px;
  background: color-mix(in srgb, var(--chip-color) 20%, var(--be-panel));
  color: color-mix(in srgb, var(--chip-color) 62%, var(--color-fd-foreground));
}
.be-library .caption { display: grid; gap: 1px; min-width: 0; }
.be-library :is(strong,small) { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.be-library strong { font-size: 14px; font-weight: 580; }
.be-library small { color: var(--color-fd-muted-foreground); font-size: 12px; }
.disabled .symbol { filter: grayscale(1); }
.disabled strong { color: var(--color-fd-muted-foreground); }
.be-library .be-empty { flex: 1; }
.be-library footer { margin-top: 10px; border-top: 1px solid var(--be-line); padding: 10px 16px; }
.be-in-modal .be-list { padding-inline: 0; }
.be-in-modal footer { padding: 8px 0 0; }
@media (pointer: coarse) {
  .be-library .handle { display: none; }
  .filters { grid-template-columns: 1fr; }
  .filters .be-input { font-size: 16px; }
}
/* Keep results beside the filters on short screens. A single column
   plus a fixed-height flex list can leave the list with no height. */
@media (min-width: 520px) and (max-height: 580px) {
  .be-library.be-in-modal {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    grid-template-rows: minmax(0, 1fr) auto;
    column-gap: 14px;
    min-height: 180px;
  }
  .be-in-modal .bar { grid-row: 1 / -1; overflow-y: auto; gap: 8px; padding: 0 2px; }
  .be-in-modal .filters { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .be-in-modal .filters .be-row { flex-wrap: wrap; }
  .be-in-modal .be-list { height: auto; }
  .be-in-modal footer { flex-wrap: wrap; margin-top: 4px; }
}
@media (max-width: 519px) and (max-height: 580px) {
  .be-library.be-in-modal { height: auto; }
  .be-in-modal .be-list { flex: none; height: auto; overflow: visible; }
}
</style>
