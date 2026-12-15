<script setup lang="ts">
import { AlertCircle, CheckCircle2, Info, ShieldCheck, TriangleAlert } from '@lucide/vue'

withDefaults(defineProps<{
  tone?: 'warning' | 'error' | 'success' | 'privacy' | 'info'
  title?: string
}>(), { tone: 'info' })
const icons = {
  warning: TriangleAlert,
  error: AlertCircle,
  success: CheckCircle2,
  privacy: ShieldCheck,
  info: Info
}
</script>

<template>
  <div :class="['profile-note', tone]" :role="tone === 'error' ? 'alert' : tone === 'success' ? 'status' : 'note'">
    <component :is="icons[tone]" :size="17" aria-hidden="true" />
    <div>
      <strong v-if="title">{{ title }}</strong>
      <slot />
    </div>
  </div>
</template>

<style scoped>
.profile-note {
  --ink: var(--color-fd-primary);
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 12px;
  border-radius: 8px;
  color: var(--color-fd-foreground);
  background: color-mix(in srgb, var(--ink) 7%, transparent);
  font-size: 13px;
}
.warning { --ink: var(--tool-warning); }
.error { --ink: var(--tool-danger); }
.success, .privacy { --ink: var(--tool-success); }
svg { flex-shrink: 0; color: var(--ink); margin-top: 1px; }
strong { display: block; color: var(--ink); margin-bottom: 3px; }
</style>
