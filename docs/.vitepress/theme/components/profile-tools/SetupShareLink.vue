<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { Copy, Share2 } from '@lucide/vue'
import { withBase } from 'vitepress'

const props = defineProps<{ code: string; expiresAt: string; name: string }>()
const url = computed(() => typeof window === 'undefined' ? '' : new URL(withBase(`/setup/${props.code}`), window.location.origin).href)
const expiry = computed(() => {
  const date = new Date(props.expiresAt)
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString(undefined, { dateStyle: 'medium' })
})
const canShare = ref(false)
const status = ref('')
const linkInput = ref<HTMLInputElement | null>(null)

onMounted(() => { canShare.value = typeof navigator.share === 'function' })

async function copyText(value: string, label: string) {
  status.value = ''
  try {
    await navigator.clipboard.writeText(value)
  } catch {
    // Support older browsers and non-secure local previews.
    const input = document.createElement('textarea')
    input.readOnly = true
    input.value = value
    input.style.cssText = 'position:fixed;opacity:0'
    document.body.appendChild(input)
    try {
      input.select()
      if (!document.execCommand('copy')) throw new Error()
    } catch {
      if (value === props.code) status.value = 'Select and copy the code above.'
      else {
        linkInput.value?.select()
        status.value = 'Copy the link from the field above.'
      }
      return
    } finally {
      input.remove()
    }
  }
  status.value = `${label} copied.`
}

async function shareNative() {
  status.value = ''
  try {
    await navigator.share({
      title: `${props.name} - Nuvio setup`,
      text: 'Open this Nuvio configuration plan.',
      url: url.value
    })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return
    status.value = 'Could not open sharing. Copy the link instead.'
  }
}
</script>

<template>
  <div class="tool-stack profile-rule">
    <div>
      <span class="tool-hint">Share code</span>
      <div class="profile-toolbar">
        <strong class="share-code">{{ code }}</strong>
        <button type="button" class="tool-btn tool-btn--sm" aria-label="Copy code" title="Copy code" @click="copyText(code, 'Code')">
          <Copy aria-hidden="true" />
        </button>
      </div>
      <p v-if="expiry" class="tool-hint">Expires {{ expiry }}</p>
    </div>
    <label class="profile-field">
      <span>Share link</span>
      <input ref="linkInput" class="tool-input" :value="url" type="text" readonly @focus="linkInput?.select()">
    </label>
    <div class="share-buttons">
      <button type="button" class="tool-btn tool-btn--primary" @click="copyText(url, 'Link')">
        <Copy aria-hidden="true" /> Copy setup link
      </button>
      <button v-if="canShare" type="button" class="tool-btn" @click="shareNative">
        <Share2 aria-hidden="true" /> Share
      </button>
    </div>
    <p v-if="status" role="status" class="tool-hint">{{ status }}</p>
  </div>
</template>

<style scoped>
.share-buttons { display: flex; flex-wrap: wrap; gap: 8px; }
.share-buttons button { flex: 1 1 auto; }
.share-code {
  font: 600 22px/1.5 var(--vp-font-family-mono, monospace);
  letter-spacing: .06em;
  user-select: all;
}
</style>
