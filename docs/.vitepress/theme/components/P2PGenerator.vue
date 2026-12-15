<script setup>
import { ref, reactive, computed, nextTick, onBeforeUnmount, onDeactivated, onMounted, watch } from 'vue'
import { useData } from 'vitepress'
import {
  ChevronDown, CircleCheck, Code, Copy, Download,
  Eye, EyeOff, LoaderCircle, LockKeyhole, RefreshCw, Search, Settings2, SlidersHorizontal
} from '@lucide/vue'
import SetupValue from './SetupValue.vue'

const { lang } = useData()
// This tool is also embedded in both editions of the add-on guide.
const t = (en, nl) => lang.value.startsWith('nl') ? nl : en

// ---------------------------------------------------------------------------
// TAMS template resolution engine (browser port of template.ts)
// ---------------------------------------------------------------------------

const TEMPLATE_URL =
  'https://raw.githubusercontent.com/Tam-Taro/SEL-Filtering-and-Sorting/main/AIOStreams%20Templates/Tamtaro-complete-setup-template.json'
const TEMPLATE_CACHE_KEY = 'nuvio:tams-template:v1'
const TEMPLATE_CACHE_TTL = 24 * 60 * 60 * 1000 // 24 hours
const DEFAULT_INSTANCE_URL = 'https://aiostreamsfortheweebsstable.midnightignite.me'

const REMOVE = Symbol('remove')

function getNestedValue(values, key) {
  return key.split('.').reduce((value, part) => {
    if (value && typeof value === 'object') return value[part]
    return undefined
  }, values)
}

function evaluateCondition(condition, inputValues, services) {
  const expression = condition.trim()
  const orParts = expression.split(/ or (?=!?(?:inputs|services)\b)/)
  if (orParts.length > 1)
    return orParts.some((p) => evaluateCondition(p, inputValues, services))
  const xorParts = expression.split(/ xor (?=!?(?:inputs|services)\b)/)
  if (xorParts.length > 1)
    return xorParts.filter((p) => evaluateCondition(p, inputValues, services)).length % 2 === 1
  const andParts = expression.split(/ and (?=!?(?:inputs|services)\b)/)
  if (andParts.length > 1)
    return andParts.every((p) => evaluateCondition(p, inputValues, services))
  const negated = expression.startsWith('!')
  const valueExpression = negated ? expression.slice(1).trim() : expression
  const numericMatch = valueExpression.match(/^(\w+)\.(.+?)\s+(>=|<=|>|<)\s+(-?\d+(?:\.\d+)?)$/)
  if (numericMatch) {
    const [, namespace, key, operator, rawRight] = numericMatch
    const left = getNestedValue(inputValues, key)
    const leftNumber = typeof left === 'number' ? left : parseFloat(String(left ?? ''))
    const rightNumber = parseFloat(rawRight)
    let result = false
    if (namespace === 'inputs' && !isNaN(leftNumber)) {
      if (operator === '>=') result = leftNumber >= rightNumber
      if (operator === '<=') result = leftNumber <= rightNumber
      if (operator === '>') result = leftNumber > rightNumber
      if (operator === '<') result = leftNumber < rightNumber
    }
    return negated ? !result : result
  }
  const operatorMatch = valueExpression.match(/^(\w+)\.(.+?)\s+(==|!=|includes)\s+(.+)$/)
  if (operatorMatch) {
    const [, namespace, key, operator, rawRight] = operatorMatch
    const left = getNestedValue(inputValues, key)
    const right = rawRight.trim()
    let result = false
    if (namespace === 'inputs') {
      if (operator === '==') result = String(left ?? '') === right
      if (operator === '!=') result = String(left ?? '') !== right
      if (operator === 'includes')
        result = Array.isArray(left) ? left.includes(right) : typeof left === 'string' && left.includes(right)
    }
    return negated ? !result : result
  }
  if (valueExpression === 'services') {
    const result = services.length > 0
    return negated ? !result : result
  }
  const dotIndex = valueExpression.indexOf('.')
  if (dotIndex === -1) return negated
  const namespace = valueExpression.slice(0, dotIndex)
  const key = valueExpression.slice(dotIndex + 1)
  let result = false
  if (namespace === 'services') result = services.includes(key)
  else if (namespace === 'inputs') {
    const value = getNestedValue(inputValues, key)
    result = value !== undefined && value !== null && value !== '' && value !== false && !(Array.isArray(value) && value.length === 0)
  }
  return negated ? !result : result
}

function resolveReference(reference, inputValues, services) {
  const trimmed = reference.trim()
  if (trimmed === 'services') return [...services]
  if (trimmed.startsWith('inputs.')) return getNestedValue(inputValues, trimmed.slice(7))
  if (trimmed.startsWith('services.')) return services.includes(trimmed.slice(9))
  return undefined
}

function applyConditionals(value, inputValues, services) {
  if (Array.isArray(value)) {
    const output = []
    for (const item of value) {
      const obj = item
      if (obj && typeof obj === 'object' && !Array.isArray(obj) && '__if' in obj && !evaluateCondition(obj.__if, inputValues, services)) continue
      let candidate = item
      if (obj && typeof obj === 'object' && !Array.isArray(obj) && '__if' in obj) {
        const { __if: _ignored, ...rest } = obj
        candidate = '__value' in rest ? rest.__value : rest
      } else if (obj && typeof obj === 'object' && !Array.isArray(obj) && '__value' in obj) {
        candidate = obj.__value
      }
      const resolved = applyConditionals(candidate, inputValues, services)
      if (resolved === REMOVE) continue
      if (Array.isArray(resolved)) output.push(...resolved)
      else output.push(resolved)
    }
    return output
  }
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    if ('__switch' in value) {
      const resolved = resolveReference(value.__switch, inputValues, services)
      const key = resolved == null ? null : String(resolved)
      const cases = value.cases ?? {}
      const selected = key !== null && Object.prototype.hasOwnProperty.call(cases, key) ? cases[key] : (value.default ?? null)
      return applyConditionals(selected, inputValues, services)
    }
    if ('__if' in value && '__value' in value)
      return evaluateCondition(value.__if, inputValues, services) ? applyConditionals(value.__value, inputValues, services) : REMOVE
    if (value.__remove === true) return REMOVE
    const output = {}
    for (const [key, entry] of Object.entries(value)) {
      const resolved = applyConditionals(entry, inputValues, services)
      if (resolved !== REMOVE) output[key] = resolved
    }
    return output
  }
  if (typeof value !== 'string') return value
  if (value === '{{services}}') return [...services]
  const singleToken = value.match(/^\{\{(inputs|services)\.([^}]+)\}\}$/)
  if (singleToken) {
    const [, namespace, key] = singleToken
    if (namespace === 'inputs') return getNestedValue(inputValues, key) ?? ''
    if (key.includes('.')) return `{{services.${key}}}`
    return services.includes(key)
  }
  return value
    .replace(/\{\{services\}\}/g, services.join(','))
    .replace(/\{\{(inputs|services)\.([^}]+)\}\}/g, (_match, ns, key) => {
      if (ns === 'inputs') return String(getNestedValue(inputValues, key) ?? '')
      if (key.includes('.')) return `{{services.${key}}}`
      return String(services.includes(key))
    })
}

function deepClone(value) {
  // JSON round-trip is safer than structuredClone for template data that may
  // contain non-cloneable structures.
  return JSON.parse(JSON.stringify(value))
}

function collectDefaults(options) {
  const values = {}
  for (const option of options ?? []) {
    if (option.default !== undefined) values[option.id] = deepClone(option.default)
    else if (option.type === 'boolean') values[option.id] = false
    if (Array.isArray(option.subOptions))
      values[option.id] = { ...collectDefaults(option.subOptions), ...(values[option.id] ? values[option.id] : {}) }
  }
  return values
}

function containsPlaceholder(value) {
  if (typeof value === 'string') return /<.*template_placeholder>/i.test(value)
  if (Array.isArray(value)) return value.some(containsPlaceholder)
  if (value && typeof value === 'object') return Object.values(value).some(containsPlaceholder)
  return false
}

function disableMetadataDependentFeatures(config) {
  if (config.titleMatching && typeof config.titleMatching === 'object') config.titleMatching.enabled = false
  if (config.yearMatching && typeof config.yearMatching === 'object') config.yearMatching.enabled = false
  if (config.digitalReleaseFilter && typeof config.digitalReleaseFilter === 'object') config.digitalReleaseFilter.enabled = false
  if (config.bitrate && typeof config.bitrate === 'object') config.bitrate.useMetadataRuntime = false
}

/** Fetch the TAMS template (with localStorage cache). */
async function loadTemplate() {
  // Check cache first.
  try {
    const cached = localStorage.getItem(TEMPLATE_CACHE_KEY)
    if (cached) {
      const parsed = JSON.parse(cached)
      if (parsed.fetchedAt && Date.now() - parsed.fetchedAt < TEMPLATE_CACHE_TTL)
        return parsed.template
    }
  } catch {}
  const res = await fetch(TEMPLATE_URL)
  if (!res.ok) throw new Error(`Failed to fetch TAMS template (${res.status})`)
  const template = await res.json()
  if (template.metadata?.id !== 'tamtaro.complete')
    throw new Error('TAMS template is missing or invalid.')
  try {
    localStorage.setItem(TEMPLATE_CACHE_KEY, JSON.stringify({ fetchedAt: Date.now(), template }))
  } catch {}
  return template
}

/** Extract the P2P scraper addon choices from the template. */
function getAddonChoices(template) {
  const presets = template.config.presets
  if (!presets || !presets.__value || !presets.__value.cases) return []
  const p2pRaw = presets.__value.cases[''] ?? []
  return p2pRaw
    .map((p) => ({
      type: p.type,
      name: p.options?.name ?? p.type,
      category: p.category ?? 'P2P',
      enabledByDefault: p.enabled !== false,
    }))
    .filter((p) => p.type !== 'opensubtitles-v3-plus')
}

/** Build a fully-resolved P2P config from the TAMS template + user options. */
function buildP2PConfig(template, options = {}) {
  const services = [] // P2P mode = no debrid services.
  const inputValues = collectDefaults(template.metadata.inputs)
  if (options.languages) inputValues.languages = [...options.languages]
  if (options.subtitles) inputValues.subtitles = [...options.subtitles]
  if (options.addonPreset) inputValues.addonPreset = options.addonPreset
  if (options.formatterChoice) inputValues.formatterChoice = options.formatterChoice
  if (options.coreFilter) inputValues.coreFilter = options.coreFilter
  const miscDefaults = inputValues.misc ?? {}
  const addonName = options.addonName?.trim() || 'AIOStreams'
  inputValues.misc = {
    ...miscDefaults,
    addonName,
    ...(options.showStats !== undefined ? { showStats: options.showStats ? 'true' : 'false' } : {}),
  }
  if (options.timeout !== undefined)
    inputValues.includeAddon = { ...(inputValues.includeAddon ?? {}), timeout: options.timeout }
  let config = applyConditionals(template.config, inputValues, services)
  if (config === REMOVE || config === null) throw new Error('Failed to resolve TAMS template.')
  // P2P overrides.
  const strictness = options.p2pStrictness ?? 'preferred'
  if (strictness === 'required') {
    config.preferredStreamTypes = []
    config.requiredStreamTypes = ['p2p']
  } else {
    config.preferredStreamTypes = ['p2p']
    config.requiredStreamTypes = []
  }
  config.excludedStreamTypes = ['debrid']
  config.excludeUncached = true
  config.excludeCachedFromStreamTypes = ['debrid']
  config.serviceWrap = { enabled: false, reconfigureService: false }
  config.cacheAndPlay = { enabled: false, streamTypes: [] }
  config.services = []
  // Curate scrapers.
  if (Array.isArray(config.presets) && options.enabledAddons) {
    const wanted = new Set(options.enabledAddons)
    config.presets = config.presets.filter((p) => wanted.has(p.type)).map((p) => ({ ...p, enabled: true }))
  }
  // API keys.
  if (options.tmdbApiKey) config.tmdbApiKey = options.tmdbApiKey
  else {
    delete config.tmdbApiKey
    delete config.tmdbAccessToken
    disableMetadataDependentFeatures(config)
  }
  if (options.tvdbApiKey) config.tvdbApiKey = options.tvdbApiKey
  else delete config.tvdbApiKey
  // Provenance.
  config.appliedTemplates = [
    { id: template.metadata.id, version: template.metadata.version, url: TEMPLATE_URL },
  ]
  if (containsPlaceholder(config)) throw new Error('The TAMS template contains an unresolved required value.')
  return config
}

// ---------------------------------------------------------------------------
// Component state
// ---------------------------------------------------------------------------

const template = ref(null)
const templateError = ref(null)
const addons = ref([])
const languages = ref([])
const subtitles = ref([])
const templateVersion = ref('')

const mode = ref('simple')
const presetId = ref('defaults')

// Form state (shared between Simple + Advanced).
const form = reactive({
  instanceUrl: DEFAULT_INSTANCE_URL,
  addonName: '',
  languages: ['English'],
  subtitles: ['English'],
  addonPreset: 'default',
  formatterChoice: 'default',
  coreFilter: 'standard',
  p2pStrictness: 'required',
  enabledAddons: [],
  tmdbApiKey: '',
  tvdbApiKey: '',
  showStats: false,
  timeout: 15000,
})

const presets = [
  { id: 'defaults', name: 'Template defaults', nl: 'Standaardwaarden' },
  { id: 'balanced', name: 'Balanced', nl: 'Gebalanceerd' },
  { id: 'lightweight', name: 'Lightweight', nl: 'Lichtgewicht' },
  { id: '4k-max', name: 'Maximum quality', nl: 'Maximale kwaliteit' },
  { id: 'anime', name: 'Anime', nl: 'Anime' },
  { id: 'multilingual', name: 'Multilingual', nl: 'Meertalig' },
  { id: 'subs-first', name: 'Subtitles first', nl: 'Ondertiteling eerst' },
]

function applyPreset(id) {
  form.p2pStrictness = 'required'
  form.coreFilter = id === '4k-max' || id === 'anime' ? 'extended' : 'standard'
  form.languages = id === 'anime'
    ? ['Japanese', 'English']
    : id === 'multilingual'
      ? ['English', 'Spanish', 'French', 'German']
      : ['English']
  form.subtitles = id === 'subs-first' ? ['English', 'Spanish', 'French'] : ['English']
  if (id === 'defaults') {
    form.enabledAddons = defaultAddonTypes()
    return
  }
  form.enabledAddons = id === 'lightweight'
    ? ['meteor', 'torrentio']
    : id === '4k-max'
      ? ['meteor', 'comet', 'torrentio', 'torrents-db', 'peerflix', 'stremthruTorz']
      : id === 'anime'
        ? ['mediafusion', 'meteor', 'comet', 'torrentio']
        : ['meteor', 'comet', 'torrentio', 'torrents-db', 'peerflix']
}

function highlightJson(jsonStr) {
  if (!jsonStr) return ''
  const html = jsonStr
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')

  return html.replace(
    /("(\\u[a-zA-Z0-9]{4}|\\[^u]|[^\\"])*"(\s*:)?|\b(true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+-]?\d+)?)/g,
    (match) => {
      let cls = 'json-number'
      if (/^"/.test(match)) {
        if (/:$/.test(match)) {
          cls = 'json-key'
          return `<span class="${cls}">${match.replace(/:$/, '')}</span>:`
        } else {
          cls = 'json-string'
        }
      } else if (/true|false/.test(match)) {
        cls = 'json-boolean'
      } else if (/null/.test(match)) {
        cls = 'json-null'
      }
      return `<span class="${cls}">${match}</span>`
    }
  )
}

const config = ref(null)
const configJson = ref('')
const generating = ref(false)
const genError = ref(null)
const installPassword = ref('')
const installing = ref(false)
const installResult = ref(null)
const installError = ref(null)
const scraperQuery = ref('')
const showPassword = ref(false)
const showJson = ref(false)
const copyState = ref('idle')
const resultHeading = ref(null)
const editor = ref(null)
const resultOutdated = ref(false)
const advanced = computed(() => mode.value === 'advanced')
const hasKeys = computed(() => Boolean(form.tmdbApiKey || form.tvdbApiKey))
const primaryLanguage = computed({
  get: () => form.languages[0] ?? '',
  set(value) {
    // Keep other languages selected in Advanced, without duplicated choices.
    form.languages = [value, ...form.languages.slice(1).filter(language => language !== value)]
  }
})

function selection(values) {
  if (!values.length) return t('None selected', 'Niets gekozen')
  return values.length > 1 ? values[0] + ' +' + (values.length - 1) : values[0]
}

function focusSection(target) {
  nextTick(() => {
    if (!target.value?.isConnected) return
    target.value.focus({ preventScroll: true })
    target.value.scrollIntoView({ block: 'nearest' })
  })
}

function switchMode(value) {
  mode.value = value
  showPassword.value = false
}

onDeactivated(() => {
  showPassword.value = false
  showJson.value = false
})

// Recent instances (localStorage).
const recentInstances = ref([])
const RECENT_KEY = 'nuvio:recent-instances'
function loadRecent() {
  try {
    recentInstances.value = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]').slice(0, 5)
  } catch { recentInstances.value = [] }
}
function recordRecent(url) {
  try {
    const list = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]').filter((u) => u !== url)
    list.unshift(url)
    localStorage.setItem(RECENT_KEY, JSON.stringify(list.slice(0, 10)))
    loadRecent()
  } catch {}
}

function createInstallPassword() {
  const bytes = crypto.getRandomValues(new Uint8Array(18))
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%'
  return [...bytes].map((value) => alphabet[value % alphabet.length]).join('')
}

const instanceValid = computed(() => {
  try {
    const u = new URL(form.instanceUrl.trim())
    return ['https:', 'http:'].includes(u.protocol) && !u.username && !u.password && !u.search && !u.hash
  } catch { return false }
})

const scraperQueryLower = computed(() => scraperQuery.value.trim().toLowerCase())
const filteredAddons = computed(() =>
  scraperQueryLower.value
    ? addons.value.filter((a) => a.name.toLowerCase().includes(scraperQueryLower.value) || a.type.toLowerCase().includes(scraperQueryLower.value))
    : addons.value
)
const enabledCount = computed(() => addons.value.filter(addon => form.enabledAddons.includes(addon.type)).length)

const configReady = computed(() => !!config.value && !generating.value)
const canInstall = computed(() => instanceValid.value && configReady.value && !installing.value)
const instanceHost = computed(() => instanceValid.value ? new URL(form.instanceUrl.trim()).host : '')

function defaultAddonTypes() {
  return addons.value
    .filter((addon) => addon.enabledByDefault && addon.category === 'P2P')
    .map((addon) => addon.type)
}

function resetAddonsToDefault() {
  form.enabledAddons = defaultAddonTypes()
}

function enableAllVisible() {
  const visible = filteredAddons.value.map((a) => a.type)
  form.enabledAddons = [...new Set([...form.enabledAddons, ...visible])]
}
function disableAllVisible() {
  const visibleTypes = new Set(filteredAddons.value.map((a) => a.type))
  form.enabledAddons = form.enabledAddons.filter((t) => !visibleTypes.has(t))
}

// Live config generation (debounced).
let genTimer = null
async function regenerate() {
  if (!template.value) return
  generating.value = true
  try {
    const cfg = buildP2PConfig(template.value, { ...form })
    config.value = cfg
    configJson.value = JSON.stringify(cfg, null, 2)
    genError.value = null
  } catch (e) {
    config.value = null
    configJson.value = ''
    genError.value = e.message
  } finally {
    generating.value = false
  }
}
watch(form, () => {
  // Don't install, copy or download the previous settings during the debounce.
  clearTimeout(genTimer)
  generating.value = true
  copyState.value = 'idle'
  installError.value = null
  genTimer = setTimeout(regenerate, 200)
}, { deep: true })
watch([form, installPassword], () => {
  if (installResult.value) resultOutdated.value = true
})
onBeforeUnmount(() => clearTimeout(genTimer))

async function handleInstall() {
  if (!canInstall.value) return
  installing.value = true
  installError.value = null
  const instanceUrl = form.instanceUrl.trim().replace(/\/$/, '')
  const useSameOriginProxy = instanceUrl === DEFAULT_INSTANCE_URL
  try {
    const endpoint = useSameOriginProxy ? '/api/aiostreams/user' : `${instanceUrl}/api/v1/user`
    const password = installPassword.value || createInstallPassword()
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        config: config.value,
        password,
      }),
    })
    const body = await res.json().catch(() => null)
    if (!res.ok) {
      throw new Error(body?.detail || body?.error?.message || body?.message || body?.error || `Install failed (${res.status})`)
    }
    const data = body?.data ?? body
    if (!data?.uuid || !data?.encryptedPassword) {
      throw new Error('AIOStreams did not return a manifest identifier.')
    }
    const stremioBase = `${instanceUrl}/stremio/${encodeURIComponent(data.uuid)}/${encodeURIComponent(data.encryptedPassword)}`
    const manifestUrl = `${stremioBase}/manifest.json`
    const configureUrl = `${stremioBase}/configure`
    installResult.value = {
      manifestUrl,
      configureUrl,
      password,
    }
    resultOutdated.value = false
    showPassword.value = false
    showJson.value = false
    recordRecent(instanceUrl)
    focusSection(resultHeading)
  } catch (e) {
    const networkHint = e instanceof TypeError
      ? useSameOriginProxy
        ? ' The same-origin AIOStreams proxy is unavailable.'
        : ' Direct browser requests may be blocked by this instance CORS policy.'
      : ''
    installError.value = `${e.message || 'Manifest creation failed.'}${networkHint} You can still download the config JSON and import it manually.`
  } finally {
    installing.value = false
  }
}

async function copyConfig() {
  if (!configReady.value) return
  const json = configJson.value
  try {
    await navigator.clipboard.writeText(json)
    if (json === configJson.value) copyState.value = 'copied'
  } catch {
    if (json === configJson.value) copyState.value = 'manual'
  }
}

function downloadConfig() {
  if (!configReady.value) return
  const blob = new Blob([configJson.value], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = 'aiostreams-p2p-config.json'
  a.click()
  URL.revokeObjectURL(url)
}

// ---------------------------------------------------------------------------
// Init
// ---------------------------------------------------------------------------

async function initTemplate() {
  templateError.value = null
  try {
    const tpl = await loadTemplate()
    templateVersion.value = tpl.metadata.version
    addons.value = getAddonChoices(tpl)
    // Extract language + subtitle options from the template inputs.
    const langInput = tpl.metadata.inputs.find((i) => i.id === 'languages')
    const subInput = tpl.metadata.inputs.find((i) => i.id === 'subtitles')
    languages.value = (langInput?.options || []).map((o) => ({ value: o.value, label: o.label || o.value }))
    subtitles.value = (subInput?.options || []).map((o) => ({ value: o.value, label: o.label || o.value }))
    // Apply recommended defaults.
    template.value = tpl
    form.enabledAddons = defaultAddonTypes()
    await regenerate()
  } catch (e) {
    templateError.value = e.message
  }
}

onMounted(() => {
  loadRecent()
  initTemplate()
})
</script>

<template>
  <div class="p2p-generator wiki-tool not-prose tool-stack">
    <div v-if="templateError" class="tool-panel tool-stack">
      <div role="alert" class="error">
        <h3>{{ t('Couldn’t load the TAMS template', 'Kan de TAMS-sjabloon niet laden') }}</h3>
        <p>{{ templateError }}</p>
      </div>
      <div>
        <button type="button" class="tool-btn" @click="initTemplate">
          <RefreshCw aria-hidden="true" />{{ t('Try again', 'Opnieuw proberen') }}
        </button>
      </div>
    </div>

    <div v-else-if="!template" class="tool-panel tool-group tool-muted" role="status">
      <LoaderCircle :size="18" class="spinner" aria-hidden="true" />
      {{ t('Loading the TAMS template…', 'TAMS-sjabloon laden…') }}
    </div>

    <template v-else>
      <section v-if="installResult" class="tool-panel tool-stack">
        <div class="heading">
          <h2 ref="resultHeading" tabindex="-1" class="tool-group">
            <CircleCheck class="success" :size="20" aria-hidden="true" />
            {{ t('Manifest created', 'Manifest gemaakt') }}
          </h2>
          <p>
            {{ t('Paste the manifest URL in Nuvio under Content & Discovery → Addons. Keep the links and password private.',
              'Plak de manifest-URL in Nuvio onder Content & Discovery → Addons. Houd de links en het wachtwoord privé.') }}
          </p>
        </div>

        <p v-if="resultOutdated" role="status" class="warning">
          {{ t('These links use your previous settings. Create a new manifest to apply your changes.',
            'Deze links gebruiken je vorige instellingen. Maak een nieuw manifest om je wijzigingen toe te passen.') }}
        </p>

        <SetupValue :label="t('Manifest URL', 'Manifest-URL')" :value="installResult.manifestUrl" />
        <SetupValue :label="t('Configure URL', 'Configuratie-URL')" :value="installResult.configureUrl" />
        <SetupValue :label="t('Password', 'Wachtwoord')" :value="installResult.password" />
        <div>
          <button type="button" class="tool-btn" @click="focusSection(editor)">
            <Settings2 aria-hidden="true" />{{ t('Edit settings', 'Instellingen wijzigen') }}
          </button>
        </div>
      </section>

      <div class="layout">
        <section class="tool-panel tool-stack editor">
          <header class="spread tool-group">
            <h2 ref="editor" tabindex="-1">{{ t('AIOStreams settings', 'AIOStreams-instellingen') }}</h2>
            <div class="mode" role="group" :aria-label="t('Setup mode', 'Installatiemodus')">
              <button type="button" :aria-pressed="!advanced" :disabled="installing" @click="switchMode('simple')">
                {{ t('Simple', 'Eenvoudig') }}
              </button>
              <button type="button" :aria-pressed="advanced" :disabled="installing" @click="switchMode('advanced')">
                {{ t('Advanced', 'Geavanceerd') }}
              </button>
            </div>
          </header>

          <fieldset class="tool-stack" :disabled="installing" :aria-label="t('Manifest settings', 'Manifestinstellingen')">
            <div class="field">
              <label for="p2p-instance">{{ t('Instance URL', 'Instantie-URL') }}</label>
              <input id="p2p-instance" v-model="form.instanceUrl" class="tool-input" type="url" required
                placeholder="https://example.com" list="p2p-recent" spellcheck="false"
                :aria-invalid="!instanceValid" aria-describedby="p2p-instance-hint" />
              <datalist id="p2p-recent">
                <option v-for="url in recentInstances" :key="url" :value="url" />
              </datalist>
              <p v-if="!instanceValid" id="p2p-instance-hint" class="error">
                {{ t('Enter an HTTP or HTTPS base URL without credentials, a query or a fragment.',
                  'Voer een HTTP- of HTTPS-basis-URL in zonder inloggegevens, query of fragment.') }}
              </p>
              <p v-else-if="form.instanceUrl.trim().toLowerCase().startsWith('http:')" id="p2p-instance-hint" class="warning">
                {{ t('HTTP sends passwords and keys without encryption. Use HTTPS if possible.',
                  'HTTP verstuurt wachtwoorden en sleutels onversleuteld. Gebruik indien mogelijk HTTPS.') }}
              </p>
              <p v-else id="p2p-instance-hint" class="tool-hint">
                {{ t('Choose a trusted instance that allows P2P. The official ElfHosted instance doesn’t.',
                  'Kies een vertrouwde instantie die P2P toestaat. De officiële ElfHosted-instantie doet dat niet.') }}
              </p>
            </div>

            <div class="pair">
              <label class="field">
                <span>{{ t('Add-on name', 'Naam van de addon') }} <span class="tool-hint">{{ t('Optional', 'Optioneel') }}</span></span>
                <input id="p2p-name" v-model="form.addonName" type="text" class="tool-input" placeholder="AIOStreams" />
              </label>
              <label v-if="!advanced" class="field">
                <span>{{ t('Audio language', 'Audiotaal') }}</span>
                <select id="p2p-language" v-model="primaryLanguage" class="tool-input">
                  <option disabled value="">{{ t('None selected', 'Niets gekozen') }}</option>
                  <option v-for="l in languages" :key="l.value" :value="l.value">{{ l.label }}</option>
                </select>
              </label>
              <label v-else class="field">
                <span>{{ t('Starting preset', 'Voorinstelling') }}</span>
                <select id="p2p-preset" v-model="presetId" class="tool-input" @change="applyPreset(presetId)">
                  <option v-for="preset in presets" :key="preset.id" :value="preset.id">{{ t(preset.name, preset.nl) }}</option>
                </select>
              </label>
            </div>

            <details class="section">
              <summary>
                <LockKeyhole :size="16" aria-hidden="true" />
                {{ t('Manifest password', 'Manifestwachtwoord') }}
                <span class="tool-hint">{{ installPassword ? t('Custom', 'Aangepast') : t('Automatic', 'Automatisch') }}</span>
                <ChevronDown :size="16" aria-hidden="true" />
              </summary>
              <div class="field">
                <label for="p2p-password">{{ t('Password', 'Wachtwoord') }}</label>
                <div class="input-action">
                  <input id="p2p-password" v-model="installPassword" class="tool-input" :type="showPassword ? 'text' : 'password'"
                    autocomplete="new-password" spellcheck="false" aria-describedby="p2p-password-help" />
                  <button type="button" class="tool-btn" @click="showPassword = !showPassword"
                    :aria-label="showPassword ? t('Hide password', 'Verberg wachtwoord') : t('Show password', 'Toon wachtwoord')">
                    <EyeOff v-if="showPassword" aria-hidden="true" /><Eye v-else aria-hidden="true" />
                  </button>
                </div>
                <p id="p2p-password-help" class="tool-hint">
                  {{ t('Leave blank to generate a password when creating the manifest.', 'Laat dit leeg om automatisch een wachtwoord te maken.') }}
                </p>
              </div>
            </details>

            <template v-if="advanced">
              <section class="section tool-stack">
                <h3>{{ t('Filtering', 'Filters') }}</h3>
                <div class="pair">
                  <label class="field">
                    <span>{{ t('Result density', 'Aantal resultaten') }}</span>
                    <select id="p2p-filter" v-model="form.coreFilter" class="tool-input">
                      <option value="standard">{{ t('Standard SEL', 'Standaard SEL') }}</option>
                      <option value="extended">{{ t('Extended SEL', 'Uitgebreid SEL') }}</option>
                    </select>
                  </label>
                  <label class="field">
                    <span>{{ t('Formatter', 'Opmaak') }}</span>
                    <select id="p2p-formatter" v-model="form.formatterChoice" class="tool-input">
                      <option value="default">{{ t('Default', 'Standaard') }}</option>
                      <option value="min">{{ t('Minimal', 'Minimaal') }}</option>
                      <option value="tamtaro">Tamtaro</option>
                      <option value="viren">Viren</option>
                      <option value="none">{{ t('None', 'Geen') }}</option>
                    </select>
                  </label>
                </div>
                <fieldset class="enforcement">
                  <legend>{{ t('P2P enforcement', 'P2P-vereiste') }}</legend>
                  <label class="choice">
                    <input v-model="form.p2pStrictness" type="radio" name="p2p-enforcement" value="required" />
                    <span>
                      <strong>{{ t('Required', 'Vereist') }}</strong>
                      <span class="tool-hint">{{ t('Only allow raw P2P magnet streams.', 'Alleen directe P2P-magnetstreams.') }}</span>
                    </span>
                  </label>
                  <label class="choice">
                    <input v-model="form.p2pStrictness" type="radio" name="p2p-enforcement" value="preferred" />
                    <span>
                      <strong>{{ t('Preferred', 'Voorkeur') }}</strong>
                      <span class="tool-hint">{{ t('Allow other stream types as a fallback.', 'Sta andere streamtypen toe als alternatief.') }}</span>
                    </span>
                  </label>
                </fieldset>
              </section>

              <section class="section tool-stack">
                <h3>{{ t('Languages', 'Talen') }}</h3>
                <div class="pair">
                  <details class="language">
                    <summary>
                      {{ t('Audio', 'Audio') }} <span class="tool-hint">{{ selection(form.languages) }}</span>
                      <ChevronDown :size="16" aria-hidden="true" />
                    </summary>
                    <div class="choices" role="group" :aria-label="t('Audio languages', 'Audiotalen')">
                      <label v-for="l in languages" :key="l.value" class="choice">
                        <input v-model="form.languages" type="checkbox" :value="l.value" />{{ l.label }}
                      </label>
                    </div>
                  </details>
                  <details class="language">
                    <summary>
                      {{ t('Subtitles', 'Ondertiteling') }} <span class="tool-hint">{{ selection(form.subtitles) }}</span>
                      <ChevronDown :size="16" aria-hidden="true" />
                    </summary>
                    <div class="choices" role="group" :aria-label="t('Subtitle languages', 'Talen voor ondertiteling')">
                      <label v-for="l in subtitles" :key="l.value" class="choice">
                        <input v-model="form.subtitles" type="checkbox" :value="l.value" />{{ l.label }}
                      </label>
                    </div>
                  </details>
                </div>
              </section>

              <section class="section tool-stack">
                <div class="spread tool-group">
                  <h3>Scrapers <span class="tool-hint">{{ enabledCount }} / {{ addons.length }}</span></h3>
                  <button type="button" class="tool-btn tool-btn--quiet tool-btn--sm" @click="resetAddonsToDefault">
                    <RefreshCw aria-hidden="true" />{{ t('Reset scrapers', 'Herstel scrapers') }}
                  </button>
                </div>
                <div class="tool-group filters">
                  <label class="search">
                    <Search :size="16" aria-hidden="true" />
                    <input v-model="scraperQuery" type="search" class="tool-input" :aria-label="t('Find a scraper', 'Zoek een scraper')"
                      :placeholder="t('Find a scraper', 'Zoek een scraper')" />
                  </label>
                  <button type="button" class="tool-btn tool-btn--sm" :disabled="!filteredAddons.length" @click="enableAllVisible">
                    {{ t('Enable shown', 'Zichtbare aan') }}
                  </button>
                  <button type="button" class="tool-btn tool-btn--sm" :disabled="!filteredAddons.length" @click="disableAllVisible">
                    {{ t('Disable shown', 'Zichtbare uit') }}
                  </button>
                </div>
                <div v-if="filteredAddons.length" class="choices scrapers" role="group" aria-label="Scrapers">
                  <label v-for="addon in filteredAddons" :key="addon.type" class="choice">
                    <input v-model="form.enabledAddons" type="checkbox" :value="addon.type" />
                    <span>
                      <strong>{{ addon.name }}</strong>
                      <span v-if="addon.type.toLowerCase() !== addon.name.toLowerCase()" class="tool-hint">{{ addon.type }}</span>
                    </span>
                    <span class="tool-hint">{{ addon.category }}</span>
                  </label>
                </div>
                <p v-else role="status" class="tool-hint">{{ t('No scraper matches this search.', 'Geen scraper gevonden.') }}</p>
              </section>

              <details class="section">
                <summary>
                  <SlidersHorizontal :size="16" aria-hidden="true" />{{ t('API keys and timeout', 'API-sleutels en time-out') }}
                  <ChevronDown :size="16" aria-hidden="true" />
                </summary>
                <div class="tool-stack">
                  <div class="pair">
                    <label class="field">
                      <span>{{ t('TMDB API key', 'TMDB-API-sleutel') }}</span>
                      <input id="p2p-tmdb" v-model="form.tmdbApiKey" autocomplete="off" type="password" class="tool-input" :placeholder="t('Optional', 'Optioneel')" />
                    </label>
                    <label class="field">
                      <span>{{ t('TVDB API key', 'TVDB-API-sleutel') }}</span>
                      <input id="p2p-tvdb" v-model="form.tvdbApiKey" autocomplete="off" type="password" class="tool-input" :placeholder="t('Optional', 'Optioneel')" />
                    </label>
                  </div>
                  <label class="field">
                    <span class="spread tool-group">
                      {{ t('Scrape timeout', 'Time-out voor scrapers') }}
                      <output for="p2p-timeout">{{ form.timeout / 1000 }} {{ t('seconds', 'seconden') }}</output>
                    </span>
                    <input id="p2p-timeout" v-model.number="form.timeout" type="range" min="5000" max="60000" step="1000"
                      :aria-valuetext="(form.timeout / 1000) + t(' seconds', ' seconden')" />
                  </label>
                  <label class="choice">
                    <input v-model="form.showStats" type="checkbox" />
                    {{ t('Show the statistics footer', 'Toon statistieken onderaan') }}
                  </label>
                </div>
              </details>
            </template>
          </fieldset>
        </section>

        <section class="tool-panel tool-stack summary" :aria-label="t('Configuration', 'Configuratie')">
          <div class="spread tool-group">
            <h3>{{ t('Configuration', 'Configuratie') }}</h3>
            <span v-if="templateVersion" class="tool-hint">TAMS {{ templateVersion }}</span>
          </div>
          <dl>
            <div>
              <dt>P2P</dt>
              <dd>{{ form.p2pStrictness === 'required' ? t('Required', 'Vereist') : t('Preferred', 'Voorkeur') }}</dd>
            </div>
            <div><dt>Debrid</dt><dd>{{ t('Disabled', 'Uitgeschakeld') }}</dd></div>
            <div><dt>Scrapers</dt><dd>{{ enabledCount }} / {{ addons.length }}</dd></div>
            <div><dt>{{ t('Filtering', 'Filters') }}</dt><dd>{{ form.coreFilter === 'standard' ? t('Standard SEL', 'Standaard SEL') : t('Extended SEL', 'Uitgebreid SEL') }}</dd></div>
            <div><dt>{{ t('Timeout', 'Time-out') }}</dt><dd>{{ form.timeout / 1000 }} s</dd></div>
            <div><dt>Audio</dt><dd>{{ selection(form.languages) }}</dd></div>
            <div><dt>{{ t('Subtitles', 'Ondertiteling') }}</dt><dd>{{ selection(form.subtitles) }}</dd></div>
          </dl>

          <p v-if="!enabledCount" role="status" class="warning">
            {{ t('No scrapers are enabled. Choose at least one for results.', 'Er zijn geen scrapers actief. Kies er minstens één voor resultaten.') }}
          </p>
          <p v-if="genError" class="error" role="alert">
            <strong>{{ t('Couldn’t generate the configuration.', 'Kan de configuratie niet maken.') }}</strong> {{ genError }}
          </p>
          <p v-if="hasKeys" class="warning">
            {{ t('Your configuration JSON and manifest request include the API keys you entered.',
              'De configuratie-JSON en je manifestaanvraag bevatten de ingevoerde API-sleutels.') }}
          </p>
          <p v-if="installError" role="alert" class="error">{{ installError }}</p>

          <button type="button" class="tool-btn tool-btn--primary" :disabled="!canInstall" @click="handleInstall">
            <LoaderCircle v-if="installing" class="spinner" aria-hidden="true" />
            {{ installing ? t('Creating manifest…', 'Manifest maken…') : t('Create manifest', 'Manifest maken') }}
          </button>
          <p v-if="instanceHost" class="tool-hint">
            {{ t('Sends your configuration and manifest password to', 'Stuurt je configuratie en manifestwachtwoord naar') }} {{ instanceHost }}.
          </p>

          <div class="section tool-stack">
            <div class="tool-group">
              <button type="button" class="tool-btn tool-btn--sm" :disabled="!configReady" @click="downloadConfig">
                <Download aria-hidden="true" />{{ t('Download JSON', 'JSON downloaden') }}
              </button>
              <button type="button" class="tool-btn tool-btn--sm" :disabled="!configReady" @click="copyConfig">
                <Copy aria-hidden="true" />{{ t('Copy JSON', 'JSON kopiëren') }}
              </button>
            </div>
            <p v-if="copyState !== 'idle'" class="tool-hint" role="status">
              {{ copyState === 'copied' ? t('Configuration copied.', 'Configuratie gekopieerd.') :
                t('Open the preview to copy the JSON manually.', 'Open de voorvertoning om de JSON handmatig te kopiëren.') }}
            </p>
            <button type="button" class="preview-toggle" :disabled="!configReady" :aria-expanded="showJson" aria-controls="p2p-json" @click="showJson = !showJson">
              <Code :size="16" aria-hidden="true" />{{ t('Preview JSON', 'JSON bekijken') }} <ChevronDown :size="16" aria-hidden="true" />
            </button>
            <pre v-show="showJson" id="p2p-json" tabindex="0" :aria-label="t('Configuration JSON', 'Configuratie-JSON')"><code
              v-if="showJson && configReady" v-html="highlightJson(configJson)"></code></pre>
          </div>
        </section>
      </div>
    </template>
  </div>
</template>

<style scoped src="./P2PGenerator.css"></style>
