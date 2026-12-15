<script setup lang="ts">
import { ArrowDown, ArrowUp, X } from '@lucide/vue'

defineProps<{
  label: string
  index: number
  total: number
  keepOne?: boolean
}>()
defineEmits<{ move: [direction: -1 | 1]; remove: [] }>()
</script>

<template>
  <span class="order-buttons">
    <button
      type="button" class="tool-btn tool-btn--quiet tool-btn--sm"
      :aria-label="`Move ${label} up`" :disabled="index === 0" @click="$emit('move', -1)"
    ><ArrowUp aria-hidden="true" /></button>
    <button
      type="button" class="tool-btn tool-btn--quiet tool-btn--sm"
      :aria-label="`Move ${label} down`" :disabled="index === total - 1" @click="$emit('move', 1)"
    ><ArrowDown aria-hidden="true" /></button>
    <button
      type="button" class="tool-btn tool-btn--quiet tool-btn--sm"
      :aria-label="`Remove ${label}`" :disabled="keepOne && total <= 1" @click="$emit('remove')"
    ><X aria-hidden="true" /></button>
  </span>
</template>

<style scoped>
.order-buttons { display: inline-flex; gap: 4px; }
.order-buttons button { padding: 6px; min-width: 32px; }
.order-buttons button:disabled { opacity: .35; }
.order-buttons button:last-child:enabled:hover { color: var(--tool-danger); }
@media (pointer: coarse) {
  .order-buttons button { min-width: 38px; min-height: 40px; }
}
</style>
