<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import { withBase } from 'vitepress'
import { siteRoutes } from '../../../routes.mts'
import { feedbackPayload, type Diagnosis, type Issue, type Platform } from '../setupDoctorData'

const props = defineProps<{ platform: Platform; issue: Issue; diagnosis: Diagnosis }>()
const state = ref<'idle' | 'sending' | 'sent' | 'error'>('idle')
const helped = ref(false)
let request: AbortController | undefined

async function submit(helpful: boolean) {
  if (state.value === 'sending' || state.value === 'sent') return
  const controller = new AbortController()
  request = controller
  state.value = 'sending'
  helped.value = helpful
  const timeout = setTimeout(() => controller.abort(), 10_000)
  try {
    const payload = feedbackPayload(helpful, props.platform, props.issue, props.diagnosis, withBase(siteRoutes.setupDoctor))
    const response = await fetch(withBase('/api/setup-doctor/feedback'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal
    })
    if (!response.ok || (await response.json()).ok !== true) throw new Error('Feedback not recorded')
    state.value = 'sent'
  } catch {
    state.value = 'error'
  } finally {
    clearTimeout(timeout)
  }
}

onBeforeUnmount(() => request?.abort())
</script>

<template>
  <section class="doctor-feedback" aria-label="Guide feedback">
    <template v-if="state !== 'sent'">
      <div>
        <h3>Did this help?</h3>
        <p>Voting sends your device choice, issue, answers and suggested fix to the wiki. Search text stays private.</p>
      </div>
      <div class="feedback-buttons">
        <button type="button" :disabled="state === 'sending'" @click="submit(true)">Yes</button>
        <button type="button" :disabled="state === 'sending'" @click="submit(false)">Not yet</button>
      </div>
      <p v-if="state === 'sending'" role="status">Sending feedback…</p>
      <p v-if="state === 'error'" role="alert">Couldn’t send feedback. Your steps are still here. Try again later.</p>
    </template>
    <div v-else role="status">
      <h3>Thanks for the feedback.</h3>
      <p v-if="helped">
        You can also <a href="https://ko-fi.com/haaihond" target="_blank" rel="noopener noreferrer">support the wiki on Ko-fi</a>.
      </p>
      <p v-else>
        <a :href="withBase(siteRoutes.troubleshooting + '#_9-when-to-seek-further-help')" target="_blank" rel="noopener noreferrer">Prepare a support request</a>
        or tell the wiki maintainer what you tried:
        <slot />
      </p>
    </div>
  </section>
</template>

<style scoped>
.doctor-feedback {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px 24px;
  margin-top: 24px;
  padding-top: 20px;
  border-top: 1px solid var(--vp-c-border);
}
.doctor-feedback > div:first-child { flex: 1 1 260px; }
.doctor-feedback h3 { font-size: 15px; font-weight: 650; }
.doctor-feedback p {
  margin: 4px 0 0;
  color: var(--vp-c-text-2);
  font-size: 13px;
  line-height: 1.6;
}
.doctor-feedback > p { flex-basis: 100%; }
.doctor-feedback a { color: var(--doctor-ink); text-decoration: underline; text-underline-offset: 3px; }
.feedback-buttons { display: flex; gap: 8px; }
.feedback-buttons button {
  min-height: 44px;
  padding: 8px 18px;
  border: 1px solid var(--vp-c-border);
  border-radius: 10px;
  background: var(--vp-c-bg-elv);
  font-size: 14px;
  font-weight: 600;
}
.feedback-buttons button:hover { border-color: var(--doctor-ink); }
.feedback-buttons button:disabled { cursor: progress; opacity: .7; }
</style>
