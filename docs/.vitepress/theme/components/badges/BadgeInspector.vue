<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { ArrowDown, ArrowUp, Copy, ListFilter, Palette, Settings2, Trash2 } from '@lucide/vue'
import type { BadgeIssue, EditorBadge, PatternTestResult } from '../badgeEditorUtils'
import type { MatchState } from './model'
import BadgeAppearance from './BadgeAppearance.vue'
import BadgeRule from './BadgeRule.vue'

const props = defineProps<{
  badge: EditorBadge
  index: number
  total: number
  names: Map<string, string>
  issues: BadgeIssue[]
  match?: PatternTestResult
  status: MatchState
  pending: boolean
  error: string
  allowUrl: string
}>()
const emit = defineEmits<{
  update: [patch: Partial<EditorBadge>, field?: string]
  groups: []
  test: []
  remove: []
  duplicate: []
  move: [from: number, to: number]
  allow: [url: string]
}>()
const tabs = [
  { id: 'rule', label: 'Match rule', icon: ListFilter },
  { id: 'look', label: 'Appearance', icon: Palette },
  { id: 'details', label: 'Details', icon: Settings2 }
] as const
const panel = ref<HTMLElement>()
const tab = ref<typeof tabs[number]['id']>('rule')
const errors = computed(() => props.issues.filter(item => item.severity === 'error'))
const tabFor = (field: string) => {
  if (['tagColor', 'borderColor', 'imageURL', 'textColor', 'tagStyle'].includes(field)) return 'look'
  return ['type', 'id'].includes(field) ? 'details' : 'rule'
}
function focus(field: string) {
  tab.value = tabFor(field)
  nextTick(() => {
    const target = panel.value?.querySelector<HTMLInputElement>('[name="' + field + '"]')
      || panel.value?.querySelector<HTMLInputElement>('[name="keyword"]')
    if (!target) return
    const details = target.closest('details')
    if (details) details.open = true
    target.focus()
    if (field === 'name') target.select()
  })
}
function move(event: Event) {
  const input = event.target as HTMLInputElement
  const to = Math.max(1, Math.min(props.total, Math.round(input.valueAsNumber || props.index + 1)))
  input.value = String(to)
  emit('move', props.index, to - 1)
}
defineExpose({ focus })
</script>

<template>
  <section ref="panel" class="be-inspect" aria-label="Edit badge">
    <div class="top be-row">
      <h2 :title="badge.name">{{ badge.name || 'Untitled badge' }}</h2>
      <button type="button" class="be-switch" role="switch" aria-label="Badge enabled" :aria-checked="badge.isEnabled"
        @click="emit('update', { isEnabled: !badge.isEnabled })">
        {{ badge.isEnabled ? 'Enabled' : 'Disabled' }} <span />
      </button>
      <span class="be-divider" />
      <button class="be-icon" type="button" aria-label="Duplicate badge" title="Duplicate badge" @click="emit('duplicate')"><Copy :size="16" /></button>
      <button class="be-icon be-destructive" type="button" aria-label="Delete badge" title="Delete badge" @click="emit('remove')"><Trash2 :size="16" /></button>
    </div>

    <nav class="tabs" aria-label="Badge settings">
      <button v-for="item in tabs" :key="item.id" type="button" :aria-pressed="tab === item.id" @click="tab = item.id">
        <component :is="item.icon" :size="16" aria-hidden="true" />
        {{ item.label }}
        <span v-if="errors.some(issue => tabFor(issue.field) === item.id)" class="be-error" aria-label="Has errors">!</span>
      </button>
    </nav>

    <BadgeRule v-if="tab === 'rule'" :key="index" :badge="badge" :names="names" :issues="issues" :match="match"
      :status="status" :pending="pending" :error="error"
      @update="(patch, field) => emit('update', patch, field)" @groups="emit('groups')" @appearance="tab = 'look'" @test="emit('test')" />
    <BadgeAppearance v-else-if="tab === 'look'" :key="index" :badge="badge" :issues="issues" :allow-url="allowUrl"
      @update="(patch, field) => emit('update', patch, field)" @allow="emit('allow', $event)" />
    <div v-else class="be-stack">
      <div class="be-columns">
        <label class="be-field">
          Badge ID
          <input name="id" class="be-input be-mono" type="text" :value="badge.id" spellcheck="false"
            @input="emit('update', { id: ($event.target as HTMLInputElement).value.trim() }, 'id')" />
          <span v-if="issues.find(issue => issue.field === 'id')" class="be-warn">{{ issues.find(issue => issue.field === 'id')?.message }}</span>
        </label>
        <label class="be-field">
          Rule type
          <input name="type" class="be-input be-mono" type="text" :value="badge.type" spellcheck="false" placeholder="filter"
            @input="emit('update', { type: ($event.target as HTMLInputElement).value.trim() }, 'type')" />
        </label>
      </div>
      <span class="be-muted">Keep IDs unique so other editors can tell these rules apart. The standard rule type is “filter”.</span>
      <details class="be-fold">
        <summary>Pattern in the JSON file</summary>
        <textarea class="be-input be-mono" readonly rows="4" :value="badge.pattern" aria-label="Exported regex" />
      </details>
      <p class="be-muted">Badges are checked in order. Change the priority below to move this badge anywhere in the set.</p>
    </div>

    <footer class="be-row be-between">
      <div class="be-row order">
        <label for="be-priority">Priority</label>
        <input id="be-priority" type="number" min="1" :max="total" class="be-input" :value="index + 1" @change="move"
          @keydown.enter.prevent="($event.target as HTMLInputElement).blur()" />
        <span>of {{ total }}</span>
      </div>
      <div class="be-row">
        <button type="button" class="be-button be-small" aria-label="Move badge up" :disabled="index === 0" @click="emit('move', index, index - 1)">
          <ArrowUp :size="15" /><span>Up</span>
        </button>
        <button type="button" class="be-button be-small" aria-label="Move badge down" :disabled="index === total - 1" @click="emit('move', index, index + 1)">
          <ArrowDown :size="15" /><span>Down</span>
        </button>
      </div>
    </footer>
  </section>
</template>

<style scoped>
.be-inspect { container: be-edit / inline-size; min-width: 0; padding: 18px 22px 14px; }
.be-inspect .top { gap: 4px; }
.be-inspect h2 { font-size: 22px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; flex: 1; letter-spacing: -.03em; }
.be-inspect .top .be-switch { gap: 9px; font-size: 13px; font-weight: 500; padding-inline: 5px; }
.be-inspect .tabs {
  display: flex; gap: 24px; align-items: flex-end; margin-top: 9px; margin-bottom: 20px;
  border-bottom: 1px solid var(--be-line);
}
.tabs button {
  display: inline-flex; gap: 7px; align-items: center; padding: 11px 1px; margin-bottom: -1px;
  font-size: 14px; font-weight: 550; color: var(--color-fd-muted-foreground); border-bottom: 2px solid transparent;
}
.tabs button:hover { color: var(--color-fd-foreground); }
.tabs [aria-pressed="true"] { color: var(--color-fd-primary); border-color: currentColor; }
.be-inspect footer { margin-top: 20px; padding-top: 14px; border-top: 1px solid var(--be-line); flex-wrap: wrap; }
.order { color: var(--color-fd-muted-foreground); font-size: 13px; }
.order .be-input { width: 7ch; padding: 3px 4px; min-height: 32px; text-align: center; font-variant-numeric: tabular-nums; appearance: textfield; }
.order input::-webkit-inner-spin-button { appearance: none; }
@container be (max-width: 860px) {
  .be-inspect { padding-inline: 16px; }
}
@container be-edit (max-width: 428px) {
  .be-inspect .tabs { gap: 18px; }
  .tabs button { font-size: 13px; gap: 5px; }
  .be-inspect footer .be-button span { display: none; }
}
@container be-edit (max-width: 352px) {
  .be-inspect .tabs { gap: 12px; justify-content: space-between; }
  .tabs button svg { display: none; }
  .be-inspect h2 { font-size: 19px; }
  .be-inspect .top { gap: 0; }
}
@container be-edit (max-width: 274px) {
  .be-inspect .top .be-divider { display: none; }
  .be-inspect .top .be-switch { font-size: 0; gap: 0; }
  .tabs button { font-size: 12px; }
  .be-inspect .tabs { gap: 6px; }
}
@media (pointer: coarse) {
  .be-inspect .order .be-input { min-height: 38px; font-size: 16px; width: 5.5ch; }
}
</style>
