<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  Activity, Check, ChevronDown, ChevronRight, CircleCheck, Clapperboard,
  KeyRound, LockKeyhole, RefreshCw, ShieldCheck, Sparkles, Tv, Unplug, Waypoints
} from '@lucide/vue'
import type { AdminOverview, CredentialStatus, Destination, Provider } from './report'

const props = defineProps<{ report: AdminOverview, provider?: Provider }>()
const emit = defineEmits<{
  begin: [], finish: [status?: CredentialStatus], expired: [], go: [destination: Destination]
}>()

const groups = [
  { id: 'gemini', name: 'Gemini', icon: Sparkles, hue: 'blue', purpose: 'Powers Ask AI and refreshes the wiki knowledge index.',
    fields: [{ key: 'GEMINI_API_KEY', label: 'API key' }] },
  { id: 'trakt', name: 'Trakt', icon: Activity, hue: 'red', purpose: 'Connects Trakt accounts to the Sync Bridge.',
    fields: [{ key: 'TRAKT_CLIENT_ID', label: 'Client ID' }, { key: 'TRAKT_CLIENT_SECRET', label: 'Client secret' }] },
  { id: 'simkl', name: 'Simkl', icon: Tv, hue: 'gray', purpose: 'Connects Simkl accounts to the Sync Bridge.',
    fields: [{ key: 'SIMKL_CLIENT_ID', label: 'Client ID' }, { key: 'SIMKL_CLIENT_SECRET', label: 'Client secret' }] },
  { id: 'tmdb', name: 'TMDB', icon: Clapperboard, hue: 'teal', purpose: 'Use a TMDB v3 API key to add titles, artwork and descriptions to imported libraries.',
    fields: [{ key: 'TMDB_API_KEY', label: 'API key' }] },
  { id: 'penguplay', name: 'PenguPlay', icon: ShieldCheck, hue: 'orange', purpose: 'Verifies Quickstart requests with Cloudflare Turnstile before creating a configuration.',
    fields: [{ key: 'TURNSTILE_SITE_KEY', label: 'Turnstile site key' }, { key: 'TURNSTILE_SECRET_KEY', label: 'Turnstile secret key' },
      { key: 'PENGUPLAY_CREATION_KEY', label: 'Creation key' }] },
  { id: 'remapper', name: 'Remapper', icon: Waypoints, hue: 'purple', purpose: 'Checks media identities with your own resolver. Use a read-only key, never the administrator key.',
    fields: [{ key: 'REMAPPER_API_KEY', label: 'Resolver read key' }] }
] as const

const status = computed(() => props.report.credentials)
const source = (key: string) => status.value?.fields?.[key]
const secureContext = location.protocol === 'https:' || ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)
const lockReason = computed(() => {
  if (!secureContext) return 'Use HTTPS or a loopback address to manage API keys.'
  if (status.value?.issue === 'weak-secret') return 'Set a strong admin secret on the server before adding keys.'
  if (status.value?.issue === 'unavailable') return 'Stored keys could not be opened. Check the server encryption settings. Nothing will be overwritten.'
  if (!status.value?.writable || !status.value.revision) return 'This server does not support editing keys. Check that the backend is up to date.'
  return ''
})
const configured = (id: Provider) => !!props.report.integrations?.[id]
const configuredCount = computed(() => groups.filter(group => configured(group.id)).length)
const providers = computed(() => groups.map(group => {
  const sources = group.fields.map(field => source(field.key))
  const complete = configured(group.id)
  const missing = sources.filter(item => item === 'missing').length
  const label = complete ? 'Configured'
    : group.id === 'remapper' ? 'Not enabled' : missing > 0 && missing !== sources.length ? 'Incomplete' : 'Not set up'
  return { ...group, label, complete }
}))
const firstMissing = providers.value.find(group => !group.complete && group.id !== 'remapper')
const active = ref<Provider>(props.provider ?? firstMissing?.id ?? 'gemini')
const current = computed(() => providers.value.find(group => group.id === active.value)!)
const editable = (key: string) => !lockReason.value && (source(key) === 'stored' || source(key) === 'missing')
const entry = ref<HTMLFormElement>()
const busy = ref(false)
const staged = ref<string[]>([])
const dirty = ref(false)
const confirming = ref(false)
const message = ref('')
const error = ref('')
const problem = ref('')
const notification = ref<HTMLElement>()
const saveButton = ref<HTMLButtonElement>()
const cancelButton = ref<HTMLButtonElement>()
let request: AbortController | undefined

function input(key: string) {
  return entry.value?.querySelector<HTMLInputElement>('#ad-' + key)
}
function wipe() {
  entry.value?.reset()
  staged.value = []
  dirty.value = confirming.value = false
  error.value = problem.value = message.value = ''
}
function edit() {
  dirty.value = !!(staged.value.length || current.value.fields.some(field => input(field.key)?.value))
  error.value = problem.value = message.value = ''
}
function choose(next: Provider) {
  if (busy.value || next === active.value) return
  wipe()
  active.value = next
}
function drop(key: string) {
  if (staged.value.includes(key)) staged.value = staged.value.filter(name => name !== key)
  else {
    const field = input(key)
    if (field) field.value = ''
    staged.value = [...staged.value, key]
  }
  edit()
}
// Never mirror secrets into Vue state, HTML value attributes, web storage,
// URL parameters, notifications or diagnostics. Read once from the form.
function validate(field: { key: string, label: string }, value: string) {
  if (!/^[!-~]{1,512}$/.test(value)) return 'Use up to 512 printable ASCII characters without spaces.'
  if (field.key === 'REMAPPER_API_KEY' && value.length < 32) return 'Use a resolver read key with at least 32 characters.'
  if ((field.key.endsWith('_CLIENT_ID') || field.key === 'TURNSTILE_SITE_KEY') && !/^[A-Za-z0-9._~-]+$/.test(value))
    return 'Use letters, numbers, periods, underscores, tildes or hyphens.'
  return ''
}
function notify() {
  nextTick(() => notification.value?.focus())
}
function cancelConfirmation() {
  confirming.value = false
  nextTick(() => saveButton.value?.focus())
}
function escape(event: KeyboardEvent) {
  if (busy.value || confirming.value || dirty.value) {
    event.stopPropagation()
    event.preventDefault()
    if (busy.value) return
    if (confirming.value) cancelConfirmation()
    else { wipe(); message.value = 'Draft cleared.'; notify() }
  }
}
function save() {
  if (busy.value || lockReason.value || !status.value || confirming.value) return
  if (staged.value.length) {
    confirming.value = true
    nextTick(() => cancelButton.value?.focus())
    return
  }
  void commit()
}
async function commit() {
  if (busy.value || !status.value || lockReason.value) return
  const changes: Record<string, string | null> = {}
  confirming.value = false
  message.value = error.value = problem.value = ''
  for (const field of current.value.fields) {
    if (!editable(field.key)) continue
    if (staged.value.includes(field.key)) { changes[field.key] = null; continue }
    const value = input(field.key)?.value.trim()
    if (!value) continue
    const invalid = validate(field, value)
    if (invalid) {
      problem.value = field.key
      error.value = field.label + ': ' + invalid
      await nextTick()
      input(field.key)?.focus()
      return
    }
    changes[field.key] = value
  }
  const count = Object.keys(changes).length
  if (!count) {
    error.value = 'Enter a value before saving.'
    notify()
    return
  }
  const controller = new AbortController()
  request = controller
  busy.value = true
  const deadline = setTimeout(() => controller.abort(), 20_000)
  const revision = status.value.revision
  emit('begin')
  wipe()
  let result: CredentialStatus | undefined
  try {
    const response = await fetch('/api/admin/credentials', {
      method: 'POST', credentials: 'same-origin', cache: 'no-store', redirect: 'error',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ revision, changes }), signal: controller.signal
    })
    if (request !== controller) return
    if ([401, 403, 404].includes(response.status)) { emit('expired'); return }
    if (!response.ok) {
      const known: Record<number, string> = {
        400: 'The server rejected these values. Check the format and try again.',
        409: 'The configuration changed or a refresh is in progress. Review the latest status and try again.',
        413: 'These credentials are too long. Use shorter values.',
        429: 'Too many changes. Wait a minute before trying again.',
        503: 'Key storage is unavailable. Check the server configuration.'
      }
      error.value = known[response.status] || 'Save not confirmed. Check the updated status before retrying.'
      return
    }
    const next = await response.json() as CredentialStatus
    if (request !== controller) return
    if (typeof next.revision !== 'string' || next.revision === revision || !next.fields) throw new Error()
    result = next
    message.value = current.value.name + ' updated. New requests use these settings.'
  } catch {
    error.value = 'Save not confirmed. Review the refreshed status before retrying.'
  } finally {
    clearTimeout(deadline)
    if (request === controller) {
      request = undefined
      busy.value = false
      emit('finish', result)
      notify()
    }
  }
}

watch(() => status.value?.revision, () => {
  if (dirty.value && !busy.value) {
    wipe()
    error.value = 'Keys changed in another session. Draft cleared to prevent a stale save.'
    notify()
  }
})
function hideDraft() {
  if (dirty.value) wipe()
}
onMounted(() => window.addEventListener('pagehide', hideDraft))
onBeforeUnmount(() => {
  request?.abort()
  request = undefined
  window.removeEventListener('pagehide', hideDraft)
  wipe()
})
</script>

<template>
  <div class="key-intro ad-split">
    <p>Set missing credentials here. Values from <code>.env</code> or the server environment stay read-only.</p>
    <span class="ad-pill muted">{{ configuredCount }} of {{ groups.length }} configured</span>
  </div>
  <p v-if="lockReason" class="ad-notice warning" role="alert"><LockKeyhole :size="17" /> {{ lockReason }}</p>
  <details v-else-if="status?.wrapping === 'admin-secret'" class="rotation">
    <summary>Encryption uses the admin secret. Read before changing it.</summary>
    <p>To rotate the admin secret independently, set <code>ADMIN_CREDENTIALS_KEY</code> on the server before saving your first key.
      Already saved keys? Keep a secure copy, remove them here, then update the server settings, restart and add them again.</p>
  </details>
  <div class="key-grid">
    <section class="ad-box providers" aria-label="Integrations">
      <h3>Integrations</h3>
      <button v-for="group in providers" :key="group.id" type="button" :disabled="busy"
        :aria-pressed="active === group.id" :data-service="group.id" @click="choose(group.id)">
        <span class="symbol" :class="group.hue"><component :is="group.icon" :size="18" /></span>
        <span class="provider"><strong>{{ group.name }}</strong>
          <small :class="{ success: group.complete }">{{ group.label }}</small>
        </span>
        <ChevronRight class="muted" :size="15" />
      </button>
    </section>
    <div class="key-small">
      <span class="symbol" :class="current.hue"><component :is="current.icon" :size="18" /></span>
      <strong>{{ current.name }}</strong><span class="ad-foot">{{ current.label }}</span><ChevronDown :size="17" />
      <select :value="active" :disabled="busy" aria-label="Choose integration" @change="choose(($event.target as HTMLSelectElement).value as Provider)">
        <option v-for="item in providers" :key="item.id" :value="item.id">{{ item.name }} · {{ item.label }}</option>
      </select>
    </div>
    <section class="ad-box editor" :aria-label="current.name + ' credentials'" @keydown.esc="escape">
      <header class="ad-pad">
        <div class="ad-split">
          <h3>{{ current.name }}</h3>
          <span class="ad-pill" :class="current.complete ? 'success' : 'muted'">
            <CircleCheck v-if="current.complete" :size="14" /><Unplug v-else :size="14" />{{ current.label }}
          </span>
        </div>
        <p>{{ current.purpose }}</p>
      </header>
      <form :key="current.id" ref="entry" autocomplete="off" @submit.prevent="save">
        <div v-for="field in current.fields" :key="field.key" class="field">
          <div class="ad-split">
            <label :for="editable(field.key) ? 'ad-' + field.key : undefined">{{ field.label }}</label>
            <span v-if="source(field.key) === 'environment'" class="source"><LockKeyhole :size="14" /> Environment</span>
            <span v-else-if="source(field.key) === 'stored'" class="source success"><Check :size="15" /> Saved here</span>
            <span v-else class="source">{{ !lockReason ? 'Not set' : 'Unavailable' }}</span>
          </div>
          <code>{{ field.key }}</code>
          <div v-if="editable(field.key)" class="field-controls">
            <input v-if="!staged.includes(field.key)" :id="'ad-' + field.key" class="tool-input" type="password"
              :placeholder="source(field.key) === 'stored' ? 'Leave blank to keep current value' : 'Enter ' + field.label.toLowerCase()"
              autocomplete="new-password" spellcheck="false" autocorrect="off" autocapitalize="off"
              :aria-invalid="field.key === problem" :aria-describedby="field.key === problem ? 'key-message' : undefined"
              :disabled="busy || confirming" @input="edit" />
            <strong v-else class="danger">Will be removed on save</strong>
            <button v-if="source(field.key) === 'stored'" type="button" class="ad-link"
              :disabled="busy || confirming" :aria-label="(staged.includes(field.key) ? 'Keep ' : 'Remove ') + field.label"
              @click="drop(field.key)">{{ staged.includes(field.key) ? 'Keep' : 'Remove' }}</button>
          </div>
          <small v-if="field.key.endsWith('_CLIENT_ID') || field.key === 'TURNSTILE_SITE_KEY'" class="ad-foot">
            Public identifier.<template v-if="editable(field.key)"> Do not enter a secret here.</template>
          </small>
        </div>
        <p v-if="current.id === 'remapper'" class="ad-foot">
          Enable the resolver and set its URL on the server. A key alone won’t turn it on.
        </p>
        <p v-if="current.id === 'gemini'" class="ad-foot">Changing Gemini projects may require a new knowledge index.</p>
        <div v-if="message || error" id="key-message" ref="notification" tabindex="-1"
          class="ad-notice" :class="error ? 'danger' : 'success'" :role="error ? 'alert' : 'status'">
          {{ error || message }}
        </div>
        <div v-if="confirming" class="ad-notice warning confirmation">
          <span>Remove {{ current.fields.filter(f => staged.includes(f.key)).map(f => f.label).join(', ') }} from {{ current.name }}? This may disable the integration.</span>
          <div class="tool-group">
            <button ref="cancelButton" type="button" class="tool-btn" @click="cancelConfirmation">Cancel</button>
            <button type="button" class="tool-btn tool-btn--danger" @click="commit">Remove and save</button>
          </div>
        </div>
        <div v-else-if="!lockReason && current.fields.some(field => editable(field.key))" class="end">
          <button v-if="dirty" type="button" class="tool-btn tool-btn--quiet" :disabled="busy" @click="wipe">Discard</button>
          <button ref="saveButton" type="submit" class="tool-btn tool-btn--primary" :disabled="busy || !dirty">
            <RefreshCw v-if="busy" class="ad-spin" /><KeyRound v-else />{{ busy ? 'Saving…' : 'Save changes' }}
          </button>
        </div>
        <p v-else-if="!lockReason" class="ad-foot">These credentials are managed on the server.</p>
      </form>
      <footer>
        <ShieldCheck :size="17" />
        <p>Saved keys are encrypted on the server. This dashboard never shows their values. “Configured” means the settings are present, not verified by the provider.</p>
      </footer>
    </section>
  </div>
</template>

<style scoped>
.key-intro { margin-top: -9px; color: var(--dim); }
.key-intro code { font-size: 13px; }
.rotation { font-size: 13px; color: var(--dim); }
.rotation summary { width: fit-content; color: var(--accent); cursor: pointer; font-weight: 510; }
.rotation p { margin-top: 6px; max-width: 90ch; }
.key-grid { display: grid; grid-template-columns: minmax(252px, .42fr) minmax(0, 1fr); align-items: start; gap: var(--gap); }
.providers { padding: 9px; }
.providers h3 { margin: 10px 12px 13px; }
.providers button, .key-small {
  display: flex; align-items: center; gap: 12px; text-align: start; padding: 13px 12px; border-radius: 9px;
}
.providers button + button { margin-top: 3px; }
.providers button:hover { background: var(--soft); }
.providers button[aria-pressed=true] { color: var(--accent); background: var(--tint); }
.provider { display: grid; gap: 2px; margin-right: auto; }
.provider small { font-size: 12px; color: var(--dim); }
.provider small.success { color: var(--tool-success); }
.provider strong { font-weight: 560; }
.symbol {
  display: grid; width: 35px; height: 35px; place-content: center; flex: none; border-radius: 10px;
  background: color-mix(in srgb, currentColor 11%, transparent);
}
.symbol.blue { color: #4386e7; }
.symbol.red { color: #d65060; }
.symbol.gray { color: var(--dim); }
.symbol.teal { color: #129481; }
.symbol.orange { color: #d77729; }
.symbol.purple { color: var(--accent); }
.key-small { display: none; }
.editor header { border-bottom: 1px solid var(--hairline); }
.editor h3 { font-size: 21px; letter-spacing: -.035em; }
.editor header p { margin-top: 6px; color: var(--dim); font-size: 13px; }
.editor form { display: grid; gap: 19px; padding: var(--pad); }
.field label { font-weight: 560; }
.source { display: flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 490; color: var(--dim); }
.field code { display: block; overflow-wrap: anywhere; font-size: 12px; color: var(--dim); margin-top: 3px; }
.field .ad-foot { display: block; margin-top: 5px; }
.field-controls { display: flex; align-items: center; gap: 13px; margin-top: 10px; }
.field-controls input { flex: 1; }
.field-controls button { flex: none; font-size: 12px; color: var(--tool-danger); min-height: 36px; }
.field-controls strong { font-size: 13px; }
.end { display: flex; align-items: center; justify-content: flex-end; gap: 8px; }
.editor footer {
  font-size: 12px; border-top: 1px solid var(--hairline); display: flex; padding: 17px var(--pad);
  gap: 10px; color: var(--dim); line-height: 1.65;
}
.editor footer svg { margin-top: 1px; }
.editor .confirmation { display: grid; }
.editor .confirmation .tool-group { flex-wrap: wrap; }
@container admin (max-width: 760px) {
  .key-grid { grid-template-columns: minmax(0, 1fr); }
  .providers { display: none; }
  .key-small { display: flex; position: relative; border: 1px solid var(--rule); background: var(--surface); padding: 8px 13px; }
  .key-small select { position: absolute; inset: 0; width: 100%; opacity: 0; font-size: 16px; }
  .key-small:focus-within { outline: 2px solid var(--accent); }
  .key-small .ad-foot { margin-left: auto; }
  .key-intro { font-size: 13px; }
  .key-intro .ad-pill { display: none; }
  .end { flex-wrap: wrap; }
  .field-controls { flex-wrap: wrap; }
  .field-controls input { flex-basis: 185px; }
  .editor header .ad-split { display: none; }
  .editor header p { margin-top: 0; }
  .editor .ad-split { gap: 5px; }
}
</style>
