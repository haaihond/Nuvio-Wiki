<script setup lang="ts" generic="Value extends string">
defineProps<{
  label: string
  options: ReadonlyArray<{ value: string; label: string }>
}>()
const selected = defineModel<Value>({ required: true })
</script>

<template>
  <label class="profile-field">
    <span>{{ label }}</span>
    <select v-model="selected" class="tool-input">
      <option v-for="option in options" :key="option.value" :value="option.value">
        {{ option.label }}
      </option>
    </select>
  </label>
</template>
