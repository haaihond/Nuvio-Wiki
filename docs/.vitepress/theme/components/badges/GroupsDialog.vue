<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { Plus, Trash2 } from '@lucide/vue'
import { androidColorToHex, cloneGroup, withAndroidColorHex, type BadgeDocument, type BadgeGroup } from '../badgeEditorUtils'
import { availableId, makeGroup, MAX_GROUPS } from './model'
import Modal from './Modal.vue'

const props = defineProps<{ doc: BadgeDocument }>()
const emit = defineEmits<{ close: [], apply: [groups: BadgeGroup[], ids: Map<string, string>] }>()
const rows = ref(props.doc.groups.map(group => ({ oldId: group.id, data: cloneGroup(group) })))
const used = new Map<string, number>()
for (const badge of props.doc.filters) used.set(badge.groupId, (used.get(badge.groupId) || 0) + 1)
const missing = computed(() => [...used.keys()].filter(id => id && !props.doc.groups.some(g => g.id === id) && !rows.value.some(r => r.data.id === id)))
const list = ref<HTMLElement>()
const invalid = computed(() => {
  const ids = new Set<string>()
  for (const { data } of rows.value) {
    if (!data.name.trim() || !data.id.trim()) return 'Every group needs a name and ID.'
    if (ids.has(data.id.trim())) return 'Group IDs must be unique.'
    ids.add(data.id.trim())
  }
  return ''
})
const removed = computed(() => props.doc.groups.filter(group => !rows.value.some(row => row.oldId === group.id)))
const affected = computed(() => removed.value.reduce((sum, group) => sum + (used.get(group.id) || 0), 0))

function add(id = '') {
  const nextId = id || availableId('group', new Set([...used.keys(), ...rows.value.map(row => row.data.id)]))
  rows.value.push({ oldId: id, data: makeGroup(nextId, id || 'New group') })
  nextTick(() => {
    const input = list.value?.querySelector<HTMLInputElement>('.group:last-child input[type="text"]')
    input?.focus()
    input?.select()
  })
}
function apply() {
  if (invalid.value) return
  const ids = new Map<string, string>()
  for (const group of removed.value) if (group.id) ids.set(group.id, '')
  for (const row of rows.value) if (row.oldId) ids.set(row.oldId, row.data.id.trim())
  emit('apply', rows.value.map(row => ({ ...row.data, id: row.data.id.trim(), name: row.data.name.trim() })), ids)
}
</script>

<template>
  <Modal title="Manage groups" @close="emit('close')">
    <div class="be-stack">
      <p class="be-muted">Changing a group ID updates its badges. The swatch sets the default color for new custom badges.</p>
      <div ref="list" class="be-stack">
        <div v-for="({ data, oldId }, index) of rows" :key="index" class="group">
          <input type="color" class="be-picker" :aria-label="'Group ' + (index + 1) + ' color'" :value="androidColorToHex(data.color)"
            @input="data.color = data.borderColor = withAndroidColorHex(data.color, ($event.target as HTMLInputElement).value)" />
          <label class="be-field">Name · {{ oldId ? used.get(oldId) || 0 : 0 }} {{ oldId && used.get(oldId) === 1 ? 'badge' : 'badges' }}
            <input v-model="data.name" class="be-input" type="text" :aria-label="'Group ' + (index + 1) + ' name'" />
          </label>
          <label class="be-field">ID
            <input v-model="data.id" class="be-input be-mono" type="text" :aria-label="'Group ' + (index + 1) + ' ID'" />
          </label>
          <button type="button" class="be-icon be-destructive" :aria-label="'Remove group ' + data.name" @click="rows.splice(index, 1)"><Trash2 :size="16" /></button>
        </div>
      </div>
      <button v-if="missing.length" class="be-link" type="button" :disabled="rows.length + missing.length > MAX_GROUPS" @click="missing.forEach(add)">
        Define {{ missing.length }} missing {{ missing.length === 1 ? 'group' : 'groups' }} from badge IDs
      </button>
      <button type="button" class="be-button" :disabled="rows.length >= MAX_GROUPS" @click="add()"><Plus :size="16" /> Add group</button>
      <p v-if="affected" class="be-warn">{{ affected }} badges from removed groups will be kept without a group.</p>
      <p v-if="invalid" role="alert" class="be-error">{{ invalid }}</p>
    </div>
    <template #footer>
      <button type="button" class="be-button" @click="emit('close')">Cancel</button>
      <button type="button" class="be-button be-primary" :disabled="Boolean(invalid)" @click="apply">Save groups</button>
    </template>
  </Modal>
</template>

<style scoped>
.group { display: grid; align-items: end; grid-template-columns: auto minmax(0, 1fr) minmax(0, 1fr) auto; gap: 10px; }
@media (max-width: 455px) {
  .group { grid-template-columns: auto minmax(0, 1fr) auto; gap: 6px; border-bottom: 1px solid var(--be-line); padding-bottom: 12px; }
  .group label:last-of-type { grid-column: 2; grid-row: 2; }
}
</style>
