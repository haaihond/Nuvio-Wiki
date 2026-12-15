<script setup lang="ts">
import localSearchIndex from '@localSearchIndex'
import MiniSearch from 'minisearch'
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { useData, withBase } from 'vitepress'
import { ArrowDown, ArrowUp, ArrowUpRight, BookOpen, CornerDownLeft, Search, Send, Sparkles, Trash2, X } from '@lucide/vue'
import { renderMarkdown } from './aiMarkdown'
import { tools } from '../toolCatalog'

const props = defineProps<{ isDutch: boolean }>()
const emit = defineEmits<{ close: [] }>()
const { localeIndex } = useData()
const local = (english: string, dutch: string) => props.isDutch ? dutch : english
const dialog = ref<HTMLDialogElement>()
const input = ref<HTMLInputElement>()
const list = ref<HTMLElement>()
const tab = ref<'search' | 'ai'>('search')
const query = ref('')
const selected = ref(0)
const controller = new AbortController()

function close() {
  dialog.value?.close()
  emit('close')
}
function switchTo(next: typeof tab.value) {
  if (privateInput.value) query.value = ''
  tab.value = next
  nextTick(() => input.value?.focus())
}

let previousOverflow = ''
onMounted(() => {
  previousOverflow = document.body.style.overflow
  document.body.style.overflow = 'hidden'
  dialog.value?.showModal()
  input.value?.focus()
  window.addEventListener('popstate', close)
  void loadIndex()
})
onBeforeUnmount(() => {
  controller.abort()
  dialog.value?.close()
  document.body.style.overflow = previousOverflow
  window.removeEventListener('popstate', close)
})

// Admin input is ephemeral. It must not be sent to a search index, a chat,
// browser history, logs or web storage. The server alone verifies the session.
const ADMIN_TRIGGER_PREFIX = 'nuvio-admin:'
const privateInput = computed(() => query.value.trimStart().startsWith(ADMIN_TRIGGER_PREFIX))
const NuvioAdminDashboard = defineAsyncComponent(() => import('./NuvioAdminDashboard.vue'))
const dashboard = ref(false)
const unlocking = ref(false)

function isStrongAdminCandidate(value: string) {
  if (!value.startsWith(ADMIN_TRIGGER_PREFIX)) return false
  const suffix = value.slice(ADMIN_TRIGGER_PREFIX.length)
  if (suffix === 'codex') return true
  if (suffix.length < 43 || !/^[A-Za-z0-9_-]+$/.test(suffix)) return false

  const characterClasses = [
    /[a-z]/.test(suffix),
    /[A-Z]/.test(suffix),
    /\d/.test(suffix),
    /[_-]/.test(suffix)
  ].filter(Boolean).length

  return characterClasses >= 3
}

async function unlock() {
  if (unlocking.value || tab.value !== 'search' || controller.signal.aborted) return
  const candidate = query.value.trim()
  if (!isStrongAdminCandidate(candidate)) return

  unlocking.value = true
  try {
    const response = await fetch('/api/admin/session', {
      method: 'POST', credentials: 'same-origin', redirect: 'error', signal: controller.signal,
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ secret: candidate })
    })
    if (response.status !== 201 || (await response.json()).ok !== true) return
    if (candidate !== query.value.trim() || controller.signal.aborted) return
    dialog.value?.close()
    dashboard.value = true
  } catch {
    // Failed unlocks do not confirm the existence of the dashboard.
  } finally {
    if (candidate === query.value.trim()) query.value = ''
    unlocking.value = false
  }
}

watch([tab, query, unlocking], ([current, value, busy], _, onCleanup) => {
  if (busy || current !== 'search' || !isStrongAdminCandidate(value.trim())) return
  const timeout = setTimeout(unlock, 700)
  onCleanup(() => clearTimeout(timeout))
})

type Entry = { id: string; title: string; titles: string[]; text: string }
const index = shallowRef<MiniSearch<Entry>>()
const indexFailed = ref(false)
const exampleLinks = computed<Entry[]>(() => [
  { title: local('Quick start guide', 'Snel aan de slag'), id: withBase(local('/quick-start', '/nl/quick-start')), titles: [], text: '' },
  { title: local('Installation guides', 'Installatie'), id: withBase(local('/installation/', '/nl/installation/')), titles: [], text: '' },
  { title: 'Tools', id: withBase('/tools'), titles: [], text: '' },
  { title: 'Setup Doctor', id: withBase('/tools/setup-doctor'), titles: [], text: '' }
])

async function loadIndex() {
  try {
    const source = await localSearchIndex[localeIndex.value]()
    const fields = ['title', 'titles', 'text']
    const search = MiniSearch.loadJSON<Entry>(source.default, {
      fields, storeFields: fields,
      searchOptions: {
        fuzzy: 0.2, prefix: true, boost: { title: 4, text: 2, titles: 1 },
        boostDocument: (id, word, entry) =>
          String(id).includes('/tools#') && String(entry?.title ?? '').toLocaleLowerCase().includes(word) ? 3 : 1
      }
    })
    // Interactive pages have no Markdown headings for VitePress to index.
    const extra = [
      ...tools.map(tool => ({
        title: tool.name, titles: ['Tools'], text: tool.summary, id: withBase('/tools#' + tool.id)
      })),
      { title: 'Service status', titles: ['Tools'], text: 'Nuvio services uptime and outages', id: withBase('/status') },
      ...exampleLinks.value
    ]
    for (const item of extra) if (!search.has(item.id)) search.add(item)
    index.value = search
  } catch {
    indexFailed.value = true
  }
}

// Treat search text and excerpts as plain text, never as Vue templates or HTML.
const term = computed(() => privateInput.value || tab.value !== 'search' ? '' : query.value.trim())
const results = computed<Entry[]>(() => {
  if (privateInput.value || tab.value !== 'search') return []
  if (!term.value) return exampleLinks.value
  return (index.value?.search(term.value) ?? []).slice(0, 12).map(match => ({
    id: match.id, title: match.title || match.id, titles: match.titles ?? [], text: match.text || ''
  }))
})
watch(results, () => {
  selected.value = 0
  if (list.value) list.value.scrollTop = 0
})

function excerpt(text: string) {
  const clean = text.replace(/\s+/g, ' ').trim()
  const at = clean.toLocaleLowerCase().indexOf(term.value.toLocaleLowerCase())
  const start = Math.max(0, at - 35)
  return (start ? '…' : '') + clean.slice(start, start + 140) + (clean.length > start + 140 ? '…' : '')
}
function navigate(event: KeyboardEvent) {
  if (event.isComposing || tab.value !== 'search' || !results.value.length) return
  if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
  event.preventDefault()
  const count = results.value.length
  selected.value = (selected.value + (event.key === 'ArrowDown' ? 1 : -1) + count) % count
  list.value?.children[selected.value]?.scrollIntoView({ block: 'nearest' })
}
function submit() {
  if (privateInput.value) {
    if (tab.value === 'search' && isStrongAdminCandidate(query.value.trim())) void unlock()
    else query.value = ''
    return
  }
  if (tab.value === 'ai') void ask()
  else list.value?.querySelectorAll('a')[selected.value]?.click()
}

type Message = { role: 'user' | 'model'; content: string }
const messages = ref<Message[]>([])
const chat = ref<HTMLElement>()
const sending = ref(false)
const error = ref('')
function scrollChat() {
  nextTick(() => {
    if (chat.value) chat.value.scrollTop = chat.value.scrollHeight
  })
}
function clearChat() {
  if (sending.value) return
  messages.value = []
  error.value = ''
  query.value = ''
  input.value?.focus()
}

async function ask() {
  const text = query.value.trim()
  if (!text || privateInput.value || sending.value) return
  switchTo('ai')
  query.value = ''
  error.value = ''
  sending.value = true
  messages.value.push({ role: 'user', content: text })
  const body = JSON.stringify({ messages: messages.value })
  messages.value.push({ role: 'model', content: '' })
  const reply = messages.value.at(-1)!
  scrollChat()
  try {
    const response = await fetch('/api/ai/chat', {
      method: 'POST', body, signal: controller.signal, headers: { 'Content-Type': 'application/json' }
    })
    if (!response.ok || !response.body) {
      const result = await response.json().catch(() => ({}))
      throw new Error(result.error || local('The assistant is unavailable.', 'De assistent is niet beschikbaar.'))
    }
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
    let buffer = ''
    stream: while (true) {
      const { done, value } = await reader.read()
      buffer += value ?? ''
      const lines = buffer.split('\n')
      if (!done) buffer = lines.pop()!
      for (const line of lines) {
        if (!line.startsWith('data:')) continue
        const part = line.slice(5).trim()
        if (part === '[DONE]') break stream
        if (!part) continue
        const delta = JSON.parse(part)
        if (delta.error) throw new Error(delta.error)
        if (typeof delta.text === 'string') reply.content += delta.text
      }
      scrollChat()
      if (done) break
    }
    if (!reply.content) throw new Error(local('No answer received.', 'Geen antwoord ontvangen.'))
  } catch (reason) {
    if (!controller.signal.aborted) {
      error.value = reason instanceof Error ? reason.message : local('Try again later.', 'Probeer het later opnieuw.')
      if (!reply.content) messages.value.pop()
    }
  } finally {
    sending.value = false
    scrollChat()
  }
}
function followAnswerLink(event: MouseEvent) {
  if (event.target instanceof Element && event.target.closest('a.ask-ai-link')) close()
}
</script>

<template>
  <Teleport to="body">
    <NuvioAdminDashboard v-if="dashboard" @close="close" @logout="close" />
    <dialog v-else ref="dialog" class="not-prose wiki-tool wiki-search"
      :aria-label="local('Search Nuvio Wiki', 'Zoek in Nuvio Wiki')"
      @click.self="close" @cancel.prevent="close">
      <div class="search-panel">
        <div class="mode-switch">
          <button type="button" :aria-pressed="tab === 'search'" @click="switchTo('search')">
            <BookOpen aria-hidden="true" /> {{ local('Search docs', 'Zoeken') }}
          </button>
          <button type="button" :aria-pressed="tab === 'ai'" @click="switchTo('ai')">
            <Sparkles aria-hidden="true" /> {{ local('Ask AI', 'Vraag AI') }}
          </button>
          <button type="button" class="dismiss" :aria-label="local('Close', 'Sluiten')" @click="close">
            <X aria-hidden="true" />
          </button>
        </div>

        <form class="query-row" autocomplete="off" @submit.prevent="submit">
          <Search v-if="tab === 'search'" aria-hidden="true" /><Sparkles v-else aria-hidden="true" />
          <input ref="input" v-model="query" autofocus :type="privateInput ? 'password' : 'text'"
            :aria-label="tab === 'search' ? local('Search docs', 'Zoeken') : local('Ask AI', 'Vraag AI')"
            :placeholder="tab === 'search' ? local('Find a guide or tool…', 'Zoek een gids of tool…') : local('Ask about Nuvio…', 'Stel een vraag over Nuvio…')"
            :role="tab === 'search' ? 'combobox' : undefined"
            :aria-controls="tab === 'search' ? 'wiki-results' : undefined"
            :aria-expanded="tab === 'search' ? !!results.length : undefined"
            :aria-activedescendant="results[selected] ? 'wiki-result-' + selected : undefined"
            autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false"
            @keydown="navigate" />
          <button v-if="tab === 'ai'" class="tool-btn tool-btn--primary" :disabled="sending || !query.trim() || privateInput"
            type="submit" :aria-label="local('Send', 'Versturen')"><Send aria-hidden="true" /></button>
          <button v-else-if="query" type="button" class="tool-btn tool-btn--quiet"
            :aria-label="local('Clear', 'Wissen')" @click="query = ''; input?.focus()"><X aria-hidden="true" /></button>
        </form>

        <template v-if="tab === 'search'">
          <p v-if="!term && !privateInput" class="label">{{ local('Quick links', 'Snel naar') }}</p>
          <div id="wiki-results" ref="list" class="results" role="listbox" :aria-label="local('Results', 'Resultaten')">
            <a v-for="(item, i) of results" :id="'wiki-result-' + i" :key="item.id" :href="item.id" role="option"
              :aria-selected="selected === i" tabindex="-1" @pointermove="selected = i" @click="close">
              <span>
                <small v-if="item.titles.length">{{ item.titles.join(' / ') }}</small>
                <strong>{{ item.title }}</strong>
                <small v-if="item.text" class="excerpt">{{ excerpt(item.text) }}</small>
              </span>
              <CornerDownLeft v-if="selected === i" aria-hidden="true" /><ArrowUpRight v-else aria-hidden="true" />
            </a>
          </div>
          <div v-if="term && !results.length" class="empty" role="status">
            {{ indexFailed ? local('Couldn’t load search.', 'Zoeken is niet beschikbaar.')
              : index ? local('No guides or tools found.', 'Geen gidsen of tools gevonden.')
              : local('Searching…', 'Zoeken…') }}
          </div>
          <div v-if="!privateInput" class="search-footer">
            <span class="keys"><ArrowUp /><ArrowDown /> {{ local('Navigate', 'Navigeren') }} <CornerDownLeft /> {{ local('Open', 'Openen') }}</span>
            <button v-if="term" class="tool-btn tool-btn--quiet tool-btn--sm" type="button" :disabled="sending" @click="ask">
              <Sparkles aria-hidden="true" /> {{ local('Ask AI about this', 'Vraag dit aan AI') }}
            </button>
          </div>
        </template>

        <template v-else>
          <div ref="chat" class="conversation" role="log" :aria-busy="sending" @click="followAnswerLink">
            <p v-if="!messages.length" class="empty">
              {{ local('Ask a question about setup, add-ons or playback. Leave out passwords, API keys and private links.',
                'Vraag iets over de installatie, add-ons of speler. Deel geen wachtwoorden, API-sleutels of privélinks.') }}
            </p>
            <div v-for="(message, i) in messages" :key="i" :class="message.role">
              <strong>{{ message.role === 'user' ? local('You', 'Jij') : 'Nuvio AI' }}</strong>
              <p v-if="message.role === 'user'">{{ message.content }}</p>
              <div v-else-if="message.content" class="answer" v-html="renderMarkdown(message.content)" />
              <p v-else role="status">{{ local('Thinking…', 'Even geduld…') }}</p>
            </div>
            <p v-if="error" class="tool-error" role="alert">{{ error }}</p>
          </div>
          <div class="search-footer">
            <span>{{ local('AI can make mistakes.', 'AI kan fouten maken.') }}</span>
            <button v-if="messages.length" type="button" :disabled="sending"
              class="tool-btn tool-btn--quiet tool-btn--sm" @click="clearChat">
              <Trash2 aria-hidden="true" /> {{ local('Clear chat', 'Wis chat') }}
            </button>
          </div>
        </template>
      </div>
    </dialog>
  </Teleport>
</template>

<style scoped>
.wiki-search {
  position: fixed;
  inset: clamp(12px, 12dvh, 132px) 0 auto;
  margin: 0 auto;
  width: min(660px, calc(100vw - 24px));
  max-width: none;
  padding: 0;
  overflow: hidden;
  border: 1px solid var(--color-fd-border);
  border-radius: 14px;
  background: var(--color-fd-popover);
  box-shadow: 0 16px 70px #0003;
}
.wiki-search::backdrop { background: rgb(0 0 0 / 42%); backdrop-filter: blur(3px); }
.search-panel { display: flex; flex-direction: column; max-height: min(76dvh, 650px); }
.search-panel :where(svg) { width: 16px; height: 16px; flex-shrink: 0; }
.mode-switch, .query-row, .search-footer, .keys, .mode-switch button { display: flex; align-items: center; gap: 8px; }
.mode-switch, .query-row { border-bottom: 1px solid var(--color-fd-border); }
.mode-switch { padding: 9px 10px; }
.mode-switch button {
  min-height: 36px;
  padding: 6px 10px;
  border-radius: 7px;
  color: var(--color-fd-muted-foreground);
  font-weight: 500;
}
.mode-switch button:is(:hover, [aria-pressed="true"]) { color: var(--color-fd-primary); background: var(--color-fd-accent); }
.dismiss { margin-inline-start: auto; }
.query-row { min-height: 58px; padding: 6px 15px; gap: 12px; }
.query-row > svg { color: var(--color-fd-muted-foreground); width: 19px; height: 19px; }
.query-row input { flex: 1; background: transparent; padding: 8px 0; font-size: 16px; }
.query-row input:focus { outline: none; }
.query-row:focus-within { box-shadow: inset 0 -2px var(--color-fd-primary); }
.label, .empty, .search-footer, .results small { color: var(--color-fd-muted-foreground); }
.label { padding: 14px 18px 4px; font-size: 13px; font-weight: 500; }
.results, .conversation { min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: 8px; }
.results:empty { padding: 0; }
.results a { display: flex; align-items: center; gap: 10px; border-radius: 8px; padding: 10px; text-decoration: none; color: inherit; }
.results a > span { flex: 1; min-width: 0; display: grid; gap: 2px; }
.results small { font-size: 13px; }
.results .excerpt { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; }
.results strong { font-weight: 500; }
.results [aria-selected="true"] { background: var(--color-fd-accent); }
.results [aria-selected="true"] :is(strong, svg) { color: var(--color-fd-primary); }
.search-footer { flex-wrap: wrap; flex-shrink: 0; padding: 9px 16px; justify-content: space-between; font-size: 13px; border-top: 1px solid var(--color-fd-border); }
.keys svg { width: 14px; height: 14px; }
.empty { padding: 16px 18px; }
.conversation { padding: 14px 18px; }
.conversation .empty { padding: 0; }
.conversation > div { margin-block: 0 14px; display: grid; gap: 4px; }
.conversation strong { font-weight: 600; }
.model > strong, .answer :deep(a) { color: var(--color-fd-primary); }
.answer :deep(a) { text-decoration: underline; text-underline-offset: 3px; }
.answer :deep(p), .answer :deep(pre) { margin: 4px 0 10px; }
.answer :deep(code) { font-family: var(--vp-font-family-mono); background: var(--color-fd-muted); padding: 2px 3px; }
.answer :deep(pre) { background: var(--color-fd-muted); border-radius: 6px; padding: 8px 10px; white-space: pre-wrap; }
.answer :deep(ul), .answer :deep(ol) { padding-inline-start: 22px; }
.answer :deep(ul) { list-style: disc; }
.answer :deep(ol) { list-style: decimal; }
.answer :deep(h1), .answer :deep(h2), .answer :deep(h3) { font-size: 16px; font-weight: 600; }
@media (max-width: 540px), (max-height: 540px) {
  .wiki-search { top: 10px; }
  .search-panel { max-height: calc(100dvh - 24px); }
  .mode-switch { gap: 4px; }
  .mode-switch button { font-size: 13px; padding-inline: 8px; }
  .keys { display: none; }
  .keys:only-child { display: flex; }
}
</style>
