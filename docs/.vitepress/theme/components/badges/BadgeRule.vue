<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { CircleAlert, CircleCheck, Info, Plus, X } from '@lucide/vue'
import { type BadgeIssue, type EditorBadge, type PatternTestResult } from '../badgeEditorUtils'
import { emptyRule, keywordsToPattern, patternToKeywords, reasons, type MatchState } from './model'

const props = defineProps<{
  badge: EditorBadge
  names: Map<string, string>
  issues: BadgeIssue[]
  match?: PatternTestResult
  status: MatchState
  pending: boolean
  error: string
}>()
const emit = defineEmits<{
  update: [patch: Partial<EditorBadge>, field?: string]
  groups: []
  appearance: []
  test: []
}>()
const issue = (field: string) => props.issues.find(i => i.field === field)
const keywords = computed(() => patternToKeywords(props.badge.pattern))
const simple = ref(Boolean(keywords.value))
const rule = ref(keywords.value ?? emptyRule())
const token = ref('')
const word = ref<HTMLInputElement>()
const confirm = ref(false)
const entry = ref<HTMLTextAreaElement>()

watch(() => props.badge.pattern, pattern => {
  if (keywords.value && pattern) rule.value = keywords.value
  else if (!pattern) rule.value.keywords = []
  else simple.value = false
  confirm.value = false
})

function writeRule() {
  emit('update', { pattern: keywordsToPattern(rule.value) })
}
function addToken() {
  const values = token.value.split(/[,\n]/).map(value => value.trim()).filter(Boolean)
  const normalize = (value: string) => rule.value.sensitive ? value : value.toLowerCase()
  const seen = new Set(rule.value.keywords.map(normalize))
  for (const value of values) {
    if (!seen.has(normalize(value))) rule.value.keywords.push(value)
    seen.add(normalize(value))
  }
  token.value = ''
  if (values.length) writeRule()
}
function removeToken(i: number) {
  rule.value.keywords.splice(i, 1)
  writeRule()
}
function key(event: KeyboardEvent) {
  if (event.isComposing) return
  if (event.key === ',' || event.key === 'Enter') {
    event.preventDefault()
    addToken()
  } else if (event.key === 'Backspace' && !token.value && rule.value.keywords.length) {
    removeToken(rule.value.keywords.length - 1)
  }
}
function useSimple(reset = false) {
  if (!keywords.value && !reset) {
    confirm.value = true
    return
  }
  rule.value = keywords.value ?? emptyRule()
  simple.value = true
  confirm.value = false
  if (reset) writeRule()
  nextTick(() => word.value?.focus())
}
function useRegex() {
  addToken()
  confirm.value = false
  simple.value = false
  nextTick(() => entry.value?.focus())
}
</script>

<template>
  <div class="be-stack">
    <div class="be-columns">
      <label class="be-field">
        Badge name
        <input :value="badge.name" name="name" class="be-input" type="text" placeholder="e.g. 4K" autocomplete="off"
          @input="emit('update', { name: ($event.target as HTMLInputElement).value }, 'name')" />
        <span v-if="issue('name')" class="be-warn">{{ issue('name')?.message }}</span>
      </label>
      <div class="be-field">
        <div class="be-row be-between">
          <label for="be-group-input">Group</label>
          <button type="button" class="be-link" @click="emit('groups')">Manage</button>
        </div>
        <select id="be-group-input" :value="badge.groupId" name="groupId" class="be-input"
          @change="emit('update', { groupId: ($event.target as HTMLSelectElement).value })">
          <option value="">No group</option>
          <option v-for="[id, label] in names" :key="id" :value="id">{{ label }}</option>
        </select>
        <span v-if="issue('groupId')" class="be-warn">{{ issue('groupId')?.message }}</span>
      </div>
    </div>
    <div class="be-stack match-rule">
      <div class="be-row be-between">
        <label class="be-label" :for="simple ? 'be-keyword' : 'be-pattern'">{{ simple ? 'Match any keyword' : 'Match pattern' }}</label>
        <div class="be-segment" role="group" aria-label="Rule editor">
          <button type="button" :aria-pressed="simple" @click="useSimple()">Keywords</button>
          <button type="button" :aria-pressed="!simple" @click="useRegex()">Regex</button>
        </div>
      </div>
      <div v-if="confirm" class="be-stack confirm">
        <p>This regex uses custom logic. Switching to keywords clears it.</p>
        <div class="be-row">
          <button type="button" class="be-button be-small" @click="confirm = false">Keep regex</button>
          <button type="button" class="be-button be-small be-primary" @click="useSimple(true)">Replace with keywords</button>
        </div>
      </div>
      <template v-if="simple">
        <div class="tokens" :class="{ invalid: issue('pattern')?.severity === 'error' }" @click.self="word?.focus()">
          <span v-for="(item, i) in rule.keywords" :key="i" class="token">
            {{ item }}
            <button type="button" :aria-label="'Remove keyword ' + item" @click="removeToken(i)"><X :size="14" /></button>
          </span>
          <input id="be-keyword" ref="word" v-model="token" name="keyword" type="text" autocomplete="off" spellcheck="false" placeholder="Add keyword…"
            :aria-invalid="issue('pattern')?.severity === 'error'" aria-describedby="be-keyword-help" @keydown="key" @blur="addToken" />
          <button v-if="token.trim()" type="button" class="be-link add-word" aria-label="Add keyword" @mousedown.prevent @click="addToken">
            <Plus :size="18" />
          </button>
        </div>
        <span id="be-keyword-help" class="be-muted">Press Enter or use commas to add keywords.</span>
        <div class="be-row options">
          <label><input v-model="rule.whole" type="checkbox" @change="writeRule" /> Whole words</label>
          <label><input v-model="rule.sensitive" type="checkbox" @change="writeRule" /> Case sensitive</label>
        </div>
      </template>
      <template v-else>
        <textarea id="be-pattern" ref="entry" :value="badge.pattern" name="pattern" class="be-input be-mono" rows="3" spellcheck="false"
          placeholder="(?i)\b(4k|uhd)\b" :aria-invalid="issue('pattern')?.severity === 'error'"
          @input="emit('update', { pattern: ($event.target as HTMLTextAreaElement).value }, 'pattern')" />
        <span class="be-muted">Use <code>(?i)</code> at the start to ignore case. Test the pattern without enclosing slashes.</span>
      </template>
      <p v-if="issue('pattern')" :class="issue('pattern')?.severity === 'error' ? 'be-error' : 'be-warn'">
        {{ simple && !rule.keywords.length ? 'Add at least one keyword.' : issue('pattern')?.message }}
      </p>
    </div>
    <div class="feedback be-row" role="status" :class="{ success: !pending && !error && status === 'visible' }">
      <template v-if="pending">Checking the preview title…</template>
      <template v-else-if="error"><CircleAlert :size="16" /> {{ error }}</template>
      <template v-else-if="status === 'visible'">
        <CircleCheck :size="17" />
        <span>Matched <strong v-if="match?.match">“{{ match.match.length > 50 ? match.match.slice(0, 50) + '…' : match.match }}”</strong> in the preview title.</span>
      </template>
      <template v-else>
        <Info :size="16" /> <span>{{ reasons[status] }}.</span>
        <button v-if="status === 'image'" type="button" class="be-link" @click="emit('appearance')">Choose image</button>
        <button v-else-if="status === 'miss'" type="button" class="be-link" @click="emit('test')">Test titles</button>
      </template>
    </div>
    <button v-if="status !== 'image' && issue('imageURL')" type="button" class="be-row be-link image-warning" @click="emit('appearance')">
      <CircleAlert :size="15" /> {{ issue('imageURL')?.message }} Edit appearance
    </button>
  </div>
</template>

<style scoped>
.be-stack.match-rule { gap: 8px; }
.tokens {
  display: flex; flex-wrap: wrap; gap: 7px; padding: 10px;
  border-radius: 9px; border: 1px solid var(--be-input-line); cursor: text; background: var(--be-input);
}
.tokens.invalid { border-color: var(--tool-danger); }
.tokens:focus-within { outline: 2px solid var(--color-fd-ring); outline-offset: 2px; }
.token {
  display: inline-flex; gap: 5px; align-items: center; max-width: 100%; padding: 3px 4px 3px 10px;
  color: var(--color-fd-primary); border: 1px solid color-mix(in srgb, currentColor 13%, transparent);
  background: var(--color-fd-accent); border-radius: 6px; font-size: 13px; font-weight: 540;
}
.token button { display: grid; place-items: center; flex: none; width: 22px; height: 22px; border-radius: 4px; }
.token button:hover { background: var(--color-fd-accent); }
.tokens input { min-width: min(112px, 100%); flex: 1; border: none; outline: none; padding: 4px 3px; font-size: 13px; }
.tokens input:focus-visible { outline: none; }
.options.be-row { gap: 8px 18px; flex-wrap: wrap; margin-top: 3px; }
.options label { display: flex; align-items: center; gap: 7px; font-size: 13px; min-height: 28px; cursor: pointer; }
.options input { width: 15px; height: 15px; margin: 0; }
.feedback { flex-wrap: wrap; background: var(--color-fd-secondary); color: var(--color-fd-muted-foreground); padding: 12px; border-radius: 9px; font-size: 13px; }
.feedback.success { color: var(--tool-success); background: color-mix(in srgb, var(--tool-success) 8%, transparent); }
.feedback strong { font-weight: 640; }
.confirm { padding: 12px; background: var(--color-fd-secondary); border-radius: 9px; }
.confirm .be-row { flex-wrap: wrap; }
.image-warning { text-align: left; }
@container be-edit (max-width: 390px) {
  .match-rule > .be-row { flex-wrap: wrap; }
}
@media (pointer: coarse) {
  .tokens input { font-size: 16px; }
  .options label { min-height: 36px; }
  .token button { width: 26px; height: 26px; }
}
</style>
