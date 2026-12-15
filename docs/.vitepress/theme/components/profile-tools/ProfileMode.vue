<script setup lang="ts" generic="Mode extends string">
import { useId, type Component } from 'vue'

defineProps<{
  label: string
  options: ReadonlyArray<{ value: Mode; label: string; icon: Component }>
  selected: Mode
  disabled?: boolean
}>()
defineEmits<{ change: [mode: Mode] }>()
const group = useId()
</script>

<template>
  <div class="profile-mode" role="radiogroup" :aria-label="label">
    <label v-for="option in options" :key="option.value">
      <input
        type="radio"
        :name="group"
        :value="option.value"
        :disabled="disabled"
        :checked="selected === option.value"
        @change="$emit('change', option.value)"
      >
      <component :is="option.icon" :size="16" aria-hidden="true" />
      <span>{{ option.label }}</span>
    </label>
  </div>
</template>

<style scoped>
.profile-mode {
  display: inline-flex;
  width: fit-content;
  max-width: 100%;
  gap: 4px;
  padding: 4px;
  background: var(--color-fd-muted);
  border: 1px solid var(--color-fd-border);
  border-radius: 12px;
}
label {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 36px;
  padding: 6px clamp(8px, 2cqi, 16px);
  border: 1px solid transparent;
  border-radius: 8px;
  color: var(--color-fd-muted-foreground);
  font-weight: 500;
  cursor: pointer;
}
input {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  opacity: 0;
}
svg { flex-shrink: 0; }
label:has(:checked) {
  color: var(--color-fd-primary);
  background: var(--color-fd-card);
  border-color: var(--color-fd-border);
}
label:has(:focus-visible) { outline: 2px solid var(--color-fd-ring); outline-offset: 2px; }
label:has(:disabled) { opacity: .7; cursor: not-allowed; }
@container profile-tool (max-width: 380px) {
  .profile-mode { width: 100%; }
  label { flex: 1; text-align: center; min-height: 40px; }
}
</style>
