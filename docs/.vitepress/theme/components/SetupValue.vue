<script setup lang="ts">
import { computed, onDeactivated, ref, useId, watch } from 'vue'
import { useData } from 'vitepress'
import { Check, Copy, Eye, EyeOff } from '@lucide/vue'

const props = defineProps<{ label: string; value: string }>()
const { lang } = useData()
const id = useId()
const shown = ref(false)
const input = ref<HTMLInputElement>()
const state = ref<'idle' | 'copied' | 'manual'>('idle')
const t = computed(() => lang.value.startsWith('nl')
  ? {
      show: 'Toon', hide: 'Verberg', copy: 'Kopieer', copied: 'Gekopieerd',
      manual: 'Toon de waarde om deze handmatig te kopiëren.', select: 'Kopieer de geselecteerde waarde handmatig.'
    }
  : {
      show: 'Show', hide: 'Hide', copy: 'Copy', copied: 'Copied',
      manual: 'Show the value to copy it manually.', select: 'Copy the selected value manually.'
    })

async function copy() {
  const value = props.value
  try {
    await navigator.clipboard.writeText(value)
    if (value === props.value) state.value = 'copied'
  } catch {
    // Never reveal a private link or password just because clipboard access failed.
    if (value !== props.value) return
    state.value = 'manual'
    if (shown.value) input.value?.select()
  }
}

function conceal() {
  shown.value = false
  state.value = 'idle'
}

watch(() => props.value, conceal)
onDeactivated(conceal)
</script>

<template>
  <div class="setup-value">
    <label :for="id">{{ label }}</label>
    <div class="value-controls">
      <input :id="id" ref="input" class="tool-input" :value="value" :type="shown ? 'text' : 'password'"
        readonly spellcheck="false" autocomplete="off" @click="shown && input?.select()" />
      <button type="button" class="tool-btn" :aria-label="(shown ? t.hide : t.show) + ' ' + label"
        @click="shown = !shown; state = 'idle'">
        <EyeOff v-if="shown" aria-hidden="true" /><Eye v-else aria-hidden="true" />
      </button>
      <button type="button" class="tool-btn" :aria-label="(state === 'copied' ? t.copied : t.copy) + ' ' + label" @click="copy">
        <Check v-if="state === 'copied'" aria-hidden="true" /><Copy v-else aria-hidden="true" />
        <span>{{ state === 'copied' ? t.copied : t.copy }}</span>
      </button>
    </div>
    <p v-if="state !== 'idle'" role="status" class="tool-hint" :class="{ announcement: state === 'copied' }">
      {{ state === 'manual' ? (shown ? t.select : t.manual) : label + ': ' + t.copied }}
    </p>
  </div>
</template>

<style scoped>
.setup-value { display: grid; grid-template-columns: minmax(0, 1fr); gap: 6px; container: setup-value / inline-size; }
.setup-value label { font-weight: 500; }
.announcement { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
.value-controls { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; gap: 8px; }
.value-controls input { font-family: var(--font-mono, monospace); }
@container setup-value (max-width: 360px) {
  .value-controls button { width: 40px; padding: 0; }
  .value-controls button span { display: none; }
}
</style>
