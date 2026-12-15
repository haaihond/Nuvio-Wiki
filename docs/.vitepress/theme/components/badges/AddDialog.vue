<script setup lang="ts">
import { computed, ref } from 'vue'
import { Check, Plus } from '@lucide/vue'
import type { EditorBadge } from '../badgeEditorUtils'
import { categoryMap, templates } from './model'
import Modal from './Modal.vue'
import BadgeChip from './BadgeChip.vue'

const props = defineProps<{ filters: EditorBadge[] }>()
const emit = defineEmits<{ close: [], add: [templates: EditorBadge[]] }>()
const search = ref('')
const chosen = ref<EditorBadge[]>([])
const existing = computed(() => new Set(props.filters.map(badge => badge.imageURL)))
const visible = computed(() => templates.filter(badge =>
  [badge.name, badge.groupId, badge.pattern].some(value => value.toLowerCase().includes(search.value.trim().toLowerCase()))
).sort((a, b) => Number(existing.value.has(a.imageURL)) - Number(existing.value.has(b.imageURL))))
function toggle(item: EditorBadge) {
  chosen.value = chosen.value.some(b => b.id === item.id)
    ? chosen.value.filter(b => b.id !== item.id)
    : [...chosen.value, item]
}
</script>

<template>
  <Modal title="Add badges" @close="emit('close')">
    <div class="be-stack">
      <button type="button" class="be-button be-tinted" @click="emit('add', [])"><Plus :size="16" /> Create a custom badge</button>
      <label class="be-field">
        Or pick ready-made rules
        <input v-model="search" class="be-input" type="search" aria-label="Search templates" placeholder="Try HEVC, Blu-ray or stereo" />
      </label>
      <div v-if="visible.length" class="tiles">
        <button v-for="item in visible" :key="item.id" type="button" :data-template="item.id"
          :aria-pressed="chosen.some(b => b.id === item.id)" @click="toggle(item)">
          <BadgeChip :badge="item" />
          <small v-if="chosen.some(b => b.id === item.id)"><Check :size="13" /> Selected</small>
          <small v-else-if="existing.has(item.imageURL)">In set</small>
          <small v-else>{{ categoryMap.get(item.groupId)?.name }}</small>
        </button>
      </div>
      <span v-else class="be-muted">No matching templates. Try another word or create a custom badge.</span>
      <p class="be-muted">Templates use public NardBadges image links. When offline, the preview shows text instead.</p>
    </div>
    <template #footer>
      <button type="button" class="be-button" @click="emit('close')">Cancel</button>
      <button type="button" class="be-button be-primary" :disabled="!chosen.length" @click="emit('add', chosen)">
        Add {{ chosen.length || '' }} {{ chosen.length === 1 ? 'badge' : 'badges' }}
      </button>
    </template>
  </Modal>
</template>

<style scoped>
.tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(126px, 100%), 1fr)); gap: 8px; }
.tiles button {
  display: grid; grid-template-columns: minmax(0, 1fr); justify-items: center; align-content: center;
  min-height: 81px; padding: 8px; border-radius: 9px; gap: 7px; background: #161423; color: #d7d2e3; border: 2px solid transparent;
}
.tiles button:hover { background: #272338; }
.tiles [aria-pressed="true"] { border-color: #bca3ff; background: #282041; }
.tiles small { display: inline-flex; align-items: center; gap: 4px; font-size: 12px; }
@media (max-width: 370px) { .tiles { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
</style>
