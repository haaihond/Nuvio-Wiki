<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { withBase } from 'vitepress'
import { siteRoutes } from '../../../routes.mts'
import { monitorState, type MonitorState } from '../setupDoctorData'
import Icon from './DoctorIcon.vue'

const status = ref<MonitorState | 'checking'>('checking')
const messages = {
  checking: 'Checking the Nuvio monitor…',
  operational: 'No incident reported by the Nuvio monitor. It does not test your account.',
  degraded: 'The monitor reports a degraded Nuvio service. Retry later before changing your setup.',
  outage: 'The monitor reports a Nuvio service outage. Check for recovery before changing your setup.',
  unknown: 'Current Nuvio status is unavailable. You can still use these checks.'
}
const request = new AbortController()
onMounted(async () => {
  const timeout = setTimeout(() => request.abort(), 8_000)
  try {
    const response = await fetch(withBase('/api/status') + '?provider=ibbylabs', {
      headers: { Accept: 'application/json' }, signal: request.signal, cache: 'no-store'
    })
    status.value = response.ok ? monitorState(await response.json()) : 'unknown'
  } catch {
    status.value = 'unknown'
  } finally {
    clearTimeout(timeout)
  }
})
onBeforeUnmount(() => request.abort())
</script>

<template>
  <div class="monitor" :class="{ incident: status === 'outage' || status === 'degraded' }" role="status">
    <Icon name="status" />
    <span>{{ messages[status] }} <a :href="withBase(siteRoutes.status)" target="_blank" rel="noopener noreferrer">View status</a></span>
  </div>
</template>

<style scoped>
.monitor {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  margin-bottom: 20px;
  padding: 12px 14px;
  border: 1px solid var(--vp-c-border);
  border-radius: 12px;
  color: var(--vp-c-text-2);
  background: var(--vp-c-bg-elv);
  font-size: 13px;
  line-height: 1.6;
}
.monitor svg { flex: none; }
.monitor.incident { background: var(--vp-c-warning-soft); color: var(--vp-c-text-1); }
.monitor a { text-decoration: underline; text-underline-offset: 3px; font-weight: 600; }
</style>
