<script setup lang="ts">
import { ChevronDown } from '@lucide/vue'
import type { Component } from 'vue'

defineProps<{
  icon: Component
  title: string
  summary?: string
  open?: boolean
}>()
</script>

<template>
  <details :open="open">
    <summary>
      <component :is="icon" :size="18" aria-hidden="true" />
      <span>
        <strong>{{ title }}</strong>
        <span v-if="summary" class="tool-hint">{{ summary }}</span>
      </span>
      <ChevronDown :size="16" aria-hidden="true" />
    </summary>
    <div class="tool-stack"><slot /></div>
  </details>
</template>

<style scoped>
details + details { border-top: 1px solid var(--color-fd-border); }
summary {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 12px;
  padding-block: 16px;
  cursor: pointer;
  list-style: none;
}
summary::-webkit-details-marker { display: none; }
summary strong { font-size: 15px; font-weight: 600; }
summary svg { color: var(--color-fd-muted-foreground); }
summary:hover strong, details[open] summary > svg:first-child { color: var(--color-fd-primary); }
summary .tool-hint { display: block; margin-top: 2px; }
details[open] summary > svg:last-child { transform: rotate(180deg); }
details[open] .tool-hint { display: none; }
details > div { padding-bottom: 20px; }
</style>
