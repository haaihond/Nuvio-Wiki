<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useData, useRoute } from 'vitepress'
import { Heart, Star, ThumbsDown, ThumbsUp } from '@lucide/vue'

type SubmissionState = 'idle' | 'sending' | 'sent' | 'error'

// Older clients could save the vote against the next page during navigation.
const STORAGE_PREFIX = 'nuvio-page-feedback:v2:'
const route = useRoute()
const { page, localeIndex } = useData()
const choice = ref<boolean | null>(null)
const submissionState = ref<SubmissionState>('idle')
const pendingVotes = new Map<string, boolean>()

const isDutch = computed(() => localeIndex.value === 'nl')
const pagePath = computed(() => route.path.split(/[?#]/, 1)[0] || '/')
const voteLocked = computed(() => submissionState.value === 'sending' || submissionState.value === 'sent')

function storageKey(path: string) {
  return `${STORAGE_PREFIX}${path}`
}

function restoreVote() {
  const path = pagePath.value
  const pendingVote = pendingVotes.get(path)
  choice.value = pendingVote ?? null
  submissionState.value = pendingVote === undefined ? 'idle' : 'sending'
  if (pendingVote !== undefined || typeof window === 'undefined') return

  try {
    const stored = window.localStorage.getItem(storageKey(path))
    if (stored === 'yes' || stored === 'no') {
      choice.value = stored === 'yes'
      submissionState.value = 'sent'
    }
  } catch {
    // Feedback still works when storage is blocked.
  }
}

async function submitVote(helpful: boolean) {
  if (voteLocked.value) return

  const path = pagePath.value
  pendingVotes.set(path, helpful)
  choice.value = helpful
  submissionState.value = 'sending'

  try {
    const response = await fetch('/api/page-feedback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        helpful,
        page: path,
        title: page.value.title
      })
    })
    if (!response.ok) throw new Error(`Feedback returned HTTP ${response.status}`)

    if (pagePath.value === path) submissionState.value = 'sent'
    try {
      window.localStorage.setItem(storageKey(path), helpful ? 'yes' : 'no')
    } catch {
      // The server has the vote even if storage is unavailable.
    }
  } catch {
    if (pagePath.value === path) submissionState.value = 'error'
  } finally {
    pendingVotes.delete(path)
  }
}

watch(pagePath, restoreVote)
onMounted(restoreVote)
</script>

<template>
  <div class="page-feedback">
    <strong id="feedback-prompt">{{ isDutch ? 'Was deze pagina nuttig?' : 'Was this page helpful?' }}</strong>
    <div v-if="submissionState !== 'sent'" role="group" aria-labelledby="feedback-prompt">
      <button v-for="helpful in [true, false]" :key="String(helpful)" type="button" class="tool-btn tool-btn--sm"
        :disabled="voteLocked" :aria-pressed="choice === helpful" @click="submitVote(helpful)">
        <ThumbsUp v-if="helpful" aria-hidden="true" /><ThumbsDown v-else aria-hidden="true" />
        {{ helpful ? (isDutch ? 'Ja' : 'Yes') : (isDutch ? 'Nee' : 'No') }}
      </button>
    </div>
    <span v-if="submissionState === 'sending'" role="status">{{ isDutch ? 'Versturen…' : 'Sending…' }}</span>
    <span v-if="submissionState === 'error'" role="alert">
      {{ isDutch ? 'Versturen mislukt.' : 'Couldn’t send feedback.' }}
      <button type="button" class="tool-btn tool-btn--sm" @click="submitVote(Boolean(choice))">
        {{ isDutch ? 'Probeer opnieuw' : 'Try again' }}
      </button>
    </span>
    <span v-if="submissionState === 'sent'" role="status">
      {{ isDutch ? 'Bedankt voor je feedback.' : 'Thanks for your feedback.' }}
    </span>
    <div v-if="submissionState === 'sent' && choice">
      <a href="https://github.com/haaihond/Nuvio-Wiki" class="tool-btn tool-btn--sm" target="_blank" rel="noopener noreferrer">
        <Star aria-hidden="true" /> {{ isDutch ? 'Geef een ster' : 'Star on GitHub' }}
      </a>
      <a href="https://ko-fi.com/haaihond" class="tool-btn tool-btn--sm" target="_blank" rel="noopener noreferrer">
        <Heart aria-hidden="true" /> {{ isDutch ? 'Steun via Ko-fi' : 'Support on Ko-fi' }}
      </a>
    </div>
  </div>
</template>

<style scoped>
.page-feedback, .page-feedback div, .page-feedback span { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.page-feedback { justify-content: space-between; gap: 12px; }
.page-feedback strong { font-weight: 500; color: var(--color-fd-foreground); }
.page-feedback span { color: var(--color-fd-muted-foreground); }
.page-feedback button[aria-pressed="true"] { border-color: var(--color-fd-primary); }
</style>
