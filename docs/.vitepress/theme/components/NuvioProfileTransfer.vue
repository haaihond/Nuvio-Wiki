<script setup lang="ts">
import { computed, nextTick, onActivated, onMounted, reactive, ref } from 'vue'
import {
  ArrowRight, CheckCircle2, ChevronDown, CircleAlert, Download, FileJson,
  LockKeyhole, LogIn, LogOut, Settings2, Upload, UserRound
} from '@lucide/vue'
import { LANGUAGE_OPTIONS, PLAYER_ENGINE_OPTIONS, TARGET_OPTIONS, optionLabel } from './profile-tools/choices'
import ProfileMode from './profile-tools/ProfileMode.vue'
import ProfileNote from './profile-tools/ProfileNote.vue'
import './profile-tools/profile.css'
import {
  addonMergeKey,
  collectionMergeKey,
  deepMergeStaged,
  libraryMergeKey,
  mergeStagedRecords,
  pluginMergeKey
} from './profileTransferMerge'
import {
  ADDON_CATALOG,
  CONFIGURATION_PROFILE_DRAFT_STORAGE_KEY,
  CREDENTIAL_CATALOG,
  PROFILE_TRANSFER_STORAGE_KEY,
  configurationProfileFromTransferBackup,
  normalizeConfigurationProfile,
  serializeConfigurationProfile,
  type ConfigurationProfile
} from './configurationProfiles'

type TransferMode = 'export' | 'import'
type RestoreStrategy = 'merge' | 'replace'
type CategoryKey =
  | 'profile'
  | 'addons'
  | 'plugins'
  | 'library'
  | 'watchProgress'
  | 'watchHistory'
  | 'profileSettings'
  | 'homeCatalogSettings'
  | 'collections'

type ImportBehavior = 'update' | 'replace' | 'merge' | 'blob'

interface CategoryDefinition {
  key: CategoryKey
  label: string
  description: string
  behavior: ImportBehavior
}

interface NuvioProfile {
  profile_index: number
  name: string
  avatar_color_hex?: string | null
  uses_primary_addons?: boolean
  uses_primary_plugins?: boolean
  avatar_id?: string | null
  avatar_url?: string | null
  [key: string]: unknown
}

interface NuvioSession {
  access_token: string
  refresh_token?: string
  expires_at?: number
  expires_in?: number
  [key: string]: unknown
}

interface PlatformSettings {
  platform: string
  settings: Record<string, unknown>
}

interface ProfileBackup {
  format: 'nuvio-profile-export'
  version: 1
  apiVersion?: string
  exportedAt: string
  source: {
    profileIndex: number
    profileName: string
  }
  selectedCategories: CategoryKey[]
  platformNamespaces?: string[]
  warnings?: string[]
  data: Partial<Record<CategoryKey, unknown>>
}

interface ImportResult {
  key: CategoryKey
  label: string
  status: 'success' | 'error'
  detail: string
}

const NUVIO_BASE = 'https://api.nuvio.tv'
const NUVIO_KEY = 'sb_publishable_1Clq8rlTVACkdcZuqr6_AD__xUUC_EN'
const MAX_IMPORT_FILE_SIZE = 50 * 1024 * 1024
const MAX_PAGE_ITERATIONS = 200

const CATEGORY_DEFINITIONS: CategoryDefinition[] = [
  {
    key: 'profile',
    label: 'Profile name, picture & sharing',
    description: 'Your profile name, color, picture, and choices for sharing Main profile add-ons or plugins. PINs are not included.',
    behavior: 'update'
  },
  {
    key: 'addons',
    label: 'Add-ons',
    description: 'The add-ons installed directly on this profile, including their order and on/off state.',
    behavior: 'replace'
  },
  {
    key: 'plugins',
    label: 'Plugins',
    description: 'The plugins installed directly on this profile, including their order and on/off state.',
    behavior: 'replace'
  },
  {
    key: 'library',
    label: 'Library',
    description: 'Movies and series saved to this profile.',
    behavior: 'replace'
  },
  {
    key: 'watchProgress',
    label: 'Continue watching',
    description: 'Where you stopped watching movies and episodes.',
    behavior: 'merge'
  },
  {
    key: 'watchHistory',
    label: 'Watch history',
    description: 'Movies and episodes marked as watched.',
    behavior: 'merge'
  },
  {
    key: 'profileSettings',
    label: 'App settings',
    description: 'Preferences saved by Nuvio apps on your desktop, phone, and TV.',
    behavior: 'blob'
  },
  {
    key: 'homeCatalogSettings',
    label: 'Home screen layout',
    description: 'Home rows, hidden catalogs, and layout choices saved for this profile.',
    behavior: 'blob'
  },
  {
    key: 'collections',
    label: 'Collections',
    description: 'Custom collections, folders, covers, and pinned groups.',
    behavior: 'replace'
  }
]

const IMPORT_ORDER: CategoryKey[] = [
  'addons',
  'plugins',
  'library',
  'watchProgress',
  'watchHistory',
  'profileSettings',
  'homeCatalogSettings',
  'collections',
  'profile'
]

const ARRAY_CATEGORIES = new Set<CategoryKey>([
  'addons',
  'plugins',
  'library',
  'watchProgress',
  'watchHistory',
  'profileSettings',
  'homeCatalogSettings',
  'collections'
])

const modes = [
  { value: 'export', label: 'Export', icon: Download },
  { value: 'import', label: 'Import', icon: Upload }
] as const
const mode = ref<TransferMode>('export')
const authForm = reactive({ email: '', password: '' })
const session = ref<NuvioSession | null>(null)
const profiles = ref<NuvioProfile[]>([])
const exportProfileId = ref(1)
const importProfileId = ref<number | ''>('')
const authBusy = ref(false)
const authError = ref('')

const exportSelection = ref(new Set<CategoryKey>(CATEGORY_DEFINITIONS.map(({ key }) => key)))
const showExportChoices = ref(false)
const exportBusy = ref(false)
const exportStatus = ref('')
const exportError = ref('')
const exportWarnings = ref<string[]>([])
const exportProgress = reactive({ current: 0, total: 0 })

const fileInput = ref<HTMLInputElement | null>(null)
const readingFile = ref(false)
const reviewHeading = ref<HTMLElement | null>(null)
const reviewButton = ref<HTMLButtonElement | null>(null)
const resultHeading = ref<HTMLElement | null>(null)
const importBackup = ref<ProfileBackup | null>(null)
const importFileName = ref('')
const lastCreatedBackup = ref<ProfileBackup | null>(null)
const lastCreatedBackupName = ref('')
const restoreStrategy = ref<RestoreStrategy>('merge')
const importSelection = ref(new Set<CategoryKey>())
const showImportChoices = ref(false)
const importReviewOpen = ref(false)
const importBusy = ref(false)
const importStatus = ref('')
const importError = ref('')
const importResults = ref<ImportResult[]>([])
const importProgress = reactive({ current: 0, total: 0 })
const receivedConfigurationProfile = ref<ConfigurationProfile | null>(null)
const configurationProfileError = ref('')

const isConnected = computed(() => Boolean(session.value?.access_token) && !authBusy.value)
const busy = computed(() => readingFile.value || exportBusy.value || importBusy.value)
const exportProfile = computed(() => profiles.value.find(
  profile => Number(profile.profile_index) === Number(exportProfileId.value)
))
const importProfile = computed(() => importProfileId.value === '' ? undefined : profiles.value.find(
  profile => Number(profile.profile_index) === Number(importProfileId.value)
))
const importProfileLabel = computed(() => (
  importProfile.value ? profileOptionLabel(importProfile.value) : ''
))
const includedImportDefinitions = computed(() => CATEGORY_DEFINITIONS.filter(
  definition => importBackup.value
    && Object.prototype.hasOwnProperty.call(importBackup.value.data, definition.key)
))
const selectedImportDefinitions = computed(() => includedImportDefinitions.value.filter(
  definition => importSelection.value.has(definition.key)
))
const progressMayAffectHistory = computed(() => (
  importSelection.value.has('watchProgress') && !importSelection.value.has('watchHistory')
))
const replaceImportLabels = computed(() => restoreStrategy.value === 'replace'
  ? selectedImportDefinitions.value
    .filter(definition => definition.behavior === 'replace' || definition.behavior === 'blob')
    .map(definition => definition.label)
  : [])
const combineImportLabels = computed(() => selectedImportDefinitions.value
  .filter(definition => definition.behavior === 'merge' || (
    restoreStrategy.value === 'merge'
    && (definition.behavior === 'replace' || definition.behavior === 'blob')
  ))
  .map(definition => definition.label))
const updateImportLabels = computed(() => selectedImportDefinitions.value
  .filter(definition => definition.behavior === 'update')
  .map(definition => definition.label))
const emptyReplaceDefinitions = computed(() => selectedImportDefinitions.value.filter(definition => {
  const value = importBackup.value?.data[definition.key]
  return restoreStrategy.value === 'replace'
    && definition.behavior === 'replace'
    && Array.isArray(value)
    && value.length === 0
}))
const categories = computed(() => mode.value === 'export' ? CATEGORY_DEFINITIONS : includedImportDefinitions.value)
const selection = computed(() => mode.value === 'export' ? exportSelection.value : importSelection.value)
const showChoices = computed({
  get: () => mode.value === 'export' ? showExportChoices.value : showImportChoices.value,
  set(value: boolean) {
    if (mode.value === 'export') showExportChoices.value = value
    else showImportChoices.value = value
  }
})
const hasFailures = computed(() => importResults.value.some(result => result.status === 'error'))
const inherited = computed(() => [
  exportSelection.value.has('addons') && exportProfile.value?.uses_primary_addons && 'add-ons',
  exportSelection.value.has('plugins') && exportProfile.value?.uses_primary_plugins && 'plugins'
].filter(Boolean).join(' and '))

const receivedAddonLabels = computed(() => (
  receivedConfigurationProfile.value?.addons.map(addon => catalogLabel(ADDON_CATALOG, addon.id)) ?? []
))
const receivedCredentialLabels = computed(() => (
  receivedConfigurationProfile.value?.credentials.map(id => catalogLabel(CREDENTIAL_CATALOG, id)) ?? []
))

function loadReceivedConfigurationProfile() {
  let serialized: string | null
  try {
    serialized = window.sessionStorage.getItem(PROFILE_TRANSFER_STORAGE_KEY)
    if (!serialized) return
    window.sessionStorage.removeItem(PROFILE_TRANSFER_STORAGE_KEY)
  } catch {
    // A transfer does not require browser storage. Only the optional setup handoff does.
    return
  }
  try {
    receivedConfigurationProfile.value = normalizeConfigurationProfile(JSON.parse(serialized))
    configurationProfileError.value = ''
  } catch {
    receivedConfigurationProfile.value = null
    configurationProfileError.value = 'The shared setup plan could not be opened. No profile data was imported.'
  }
}

onMounted(loadReceivedConfigurationProfile)
onActivated(loadReceivedConfigurationProfile)

function isRecord(value: unknown): value is Record<string, any> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error)
}

function catalogLabel(catalog: unknown, id: string) {
  const entries = Array.isArray(catalog)
    ? catalog
    : Object.values(isRecord(catalog) ? catalog : {})
  const entry = entries.find(candidate => isRecord(candidate)
    && (candidate.id === id || candidate.serviceId === id))
  if (isRecord(entry)) {
    const label = entry.label ?? entry.name
    if (typeof label === 'string') return label
  }
  return id.replace(/-/g, ' ').replace(/\b\w/g, character => character.toUpperCase())
}

function storeConfigurationDraft(profile: ConfigurationProfile) {
  window.sessionStorage.setItem(
    CONFIGURATION_PROFILE_DRAFT_STORAGE_KEY,
    serializeConfigurationProfile(profile)
  )
}

function editReceivedConfigurationProfile() {
  if (!receivedConfigurationProfile.value) return
  try {
    storeConfigurationDraft(receivedConfigurationProfile.value)
    window.location.hash = 'configuration-profiles'
  } catch {
    configurationProfileError.value = 'Allow temporary storage in this browser to edit the plan.'
  }
}

function createSafeShareDraft() {
  if (!lastCreatedBackup.value) return
  try {
    const draft = configurationProfileFromTransferBackup(lastCreatedBackup.value)
    storeConfigurationDraft(draft)
    window.location.hash = 'configuration-profiles'
  } catch (error) {
    exportError.value = `A safe setup draft could not be created. ${errorMessage(error)}`
  }
}

function behaviorLabel(behavior: ImportBehavior) {
  switch (behavior) {
    case 'replace': return restoreStrategy.value === 'merge' ? 'Adds and updates' : 'Replaces what is there'
    case 'merge': return 'Adds and updates'
    case 'blob': return restoreStrategy.value === 'merge' ? 'Merges staged settings' : 'Replaces staged settings'
    default: return 'Updates the profile'
  }
}

function categoryDefinition(key: CategoryKey) {
  return CATEGORY_DEFINITIONS.find(definition => definition.key === key)!
}

function categoryCount(key: CategoryKey, value: unknown) {
  if (key === 'profile') return '1 profile'
  if (!Array.isArray(value)) return 'Invalid section'
  if (key === 'profileSettings' || key === 'homeCatalogSettings') {
    return `${value.length} saved ${value.length === 1 ? 'setting' : 'settings'}`
  }
  return `${value.length} ${value.length === 1 ? 'item' : 'items'}`
}

function profileOptionLabel(profile: NuvioProfile) {
  const name = String(profile.name || `Profile ${profile.profile_index}`)
  if (Number(profile.profile_index) !== 1) return name
  return name.toLowerCase() === 'main' ? 'Main profile' : `${name} (Main profile)`
}

function resetImportReview() {
  importReviewOpen.value = false
}

function clearImportResult() {
  importError.value = ''
  importStatus.value = ''
  importResults.value = []
  resetImportReview()
}

function clearExportResult() {
  exportError.value = ''
  exportStatus.value = ''
  exportWarnings.value = []
}

function setRestoreStrategy(nextStrategy: RestoreStrategy) {
  if (restoreStrategy.value === nextStrategy) return
  restoreStrategy.value = nextStrategy
  clearImportResult()
}

function goBack() {
  resetImportReview()
  nextTick(() => reviewButton.value?.focus())
}

function openImportReview() {
  if (!isConnected.value) {
    importError.value = 'Sign in before importing.'
    return
  }
  if (!importProfile.value) {
    importError.value = 'Choose the profile you want to import into.'
    return
  }
  if (!importSelection.value.size) {
    importError.value = 'Choose at least one type of data to import.'
    return
  }
  clearImportResult()
  importReviewOpen.value = true
  nextTick(() => reviewHeading.value?.focus())
}

function setSelection(next: Set<CategoryKey>) {
  if (busy.value) return
  if (mode.value === 'export') {
    exportSelection.value = next
    clearExportResult()
  } else {
    importSelection.value = next
    clearImportResult()
  }
}

function toggleCategory(key: CategoryKey) {
  const next = new Set(selection.value)
  next.has(key) ? next.delete(key) : next.add(key)
  setSelection(next)
}

function setMode(nextMode: TransferMode) {
  if (busy.value || mode.value === nextMode) return
  resetImportReview()
  mode.value = nextMode
  exportError.value = ''
  importError.value = ''
}

async function requestJson(url: string, options: RequestInit = {}) {
  const response = await fetch(url, options)
  const text = await response.text()
  let data: any = null

  if (text) {
    try {
      data = JSON.parse(text)
    } catch {
      data = text
    }
  }

  if (!response.ok) {
    const detail = isRecord(data)
      ? data.error_description || data.msg || data.message || data.error || JSON.stringify(data)
      : data || response.statusText
    throw new Error(`${response.status} ${detail}`)
  }

  return data
}

async function ensureToken() {
  if (!session.value?.access_token) {
    throw new Error('Sign in to Nuvio first.')
  }

  const now = Math.floor(Date.now() / 1000)
  const expiresAt = Number(session.value.expires_at || 0)
  if (!expiresAt || now < expiresAt - 90) {
    return session.value.access_token
  }

  if (!session.value.refresh_token) {
    throw new Error('Your Nuvio session expired. Sign in again.')
  }

  const data = await requestJson(`${NUVIO_BASE}/auth/v1/token?grant_type=refresh_token`, {
    method: 'POST',
    headers: {
      apikey: NUVIO_KEY,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ refresh_token: session.value.refresh_token })
  })

  session.value = normalizeSession(data)
  return session.value.access_token
}

function normalizeSession(data: any): NuvioSession {
  const now = Math.floor(Date.now() / 1000)
  return {
    ...data,
    expires_at: Number(data?.expires_at || (data?.expires_in ? now + Number(data.expires_in) : 0))
  }
}

async function nuvioRpc(name: string, body: Record<string, unknown> = {}) {
  const token = await ensureToken()
  return requestJson(`${NUVIO_BASE}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: {
      apikey: NUVIO_KEY,
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(body)
  })
}

async function nuvioRest(path: string, params: Record<string, string | number>) {
  const token = await ensureToken()
  const url = new URL(`${NUVIO_BASE}/rest/v1/${path}`)
  Object.entries(params).forEach(([key, value]) => url.searchParams.set(key, String(value)))

  return requestJson(url.toString(), {
    headers: {
      apikey: NUVIO_KEY,
      Authorization: `Bearer ${token}`,
      Accept: 'application/json'
    }
  })
}

async function signIn() {
  if (authBusy.value) return
  if (!authForm.email.trim() || !authForm.password) {
    authError.value = 'Enter your Nuvio email and password.'
    return
  }

  authBusy.value = true
  authError.value = ''

  try {
    const data = await requestJson(`${NUVIO_BASE}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: {
        apikey: NUVIO_KEY,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        email: authForm.email.trim(),
        password: authForm.password
      })
    })

    if (!data?.access_token) {
      throw new Error('Nuvio did not return an access token.')
    }

    session.value = normalizeSession(data)
    await loadProfiles()
    authForm.password = ''
  } catch (error) {
    session.value = null
    profiles.value = []
    authError.value = errorMessage(error)
  } finally {
    authBusy.value = false
  }
}

async function loadProfiles() {
  const data = await nuvioRpc('sync_pull_profiles')
  profiles.value = Array.isArray(data)
    ? data.slice().sort((a, b) => Number(a.profile_index) - Number(b.profile_index))
    : []

  if (!profiles.value.length) {
    throw new Error('No Nuvio profiles were found for this account.')
  }

  if (!profiles.value.some(profile => Number(profile.profile_index) === Number(exportProfileId.value))) {
    exportProfileId.value = Number(profiles.value[0].profile_index)
  }
  if (importProfileId.value !== ''
    && !profiles.value.some(profile => Number(profile.profile_index) === Number(importProfileId.value))) {
    importProfileId.value = ''
  }
}

function disconnect() {
  session.value = null
  profiles.value = []
  authForm.email = ''
  authForm.password = ''
  authError.value = ''
  exportStatus.value = ''
  exportError.value = ''
  exportWarnings.value = []
  importStatus.value = ''
  importError.value = ''
  importResults.value = []
  importBackup.value = null
  importFileName.value = ''
  lastCreatedBackup.value = null
  lastCreatedBackupName.value = ''
  restoreStrategy.value = 'merge'
  importSelection.value = new Set()
  importProfileId.value = ''
  showImportChoices.value = false
  resetImportReview()
}

function addExportWarning(message: string) {
  if (!exportWarnings.value.includes(message)) {
    exportWarnings.value.push(message)
  }
}

function pickFields(source: Record<string, any>, fields: string[]) {
  const result: Record<string, unknown> = {}
  fields.forEach(field => {
    if (Object.prototype.hasOwnProperty.call(source, field) && source[field] !== undefined) {
      result[field] = source[field]
    }
  })
  return result
}

function cleanProfile(profile: Record<string, any>, profileIndex = Number(profile.profile_index)) {
  return {
    profile_index: profileIndex,
    ...pickFields(profile, [
      'name',
      'avatar_color_hex',
      'uses_primary_addons',
      'uses_primary_plugins',
      'avatar_id',
      'avatar_url'
    ])
  }
}

function cleanAddon(item: Record<string, any>) {
  return pickFields(item, ['url', 'name', 'enabled', 'sort_order'])
}

function cleanPlugin(item: Record<string, any>) {
  return pickFields(item, ['url', 'name', 'enabled', 'sort_order', 'repo_type'])
}

function cleanLibraryItem(item: Record<string, any>) {
  return pickFields(item, [
    'content_id',
    'content_type',
    'name',
    'poster',
    'poster_shape',
    'background',
    'description',
    'release_info',
    'imdb_rating',
    'genres',
    'addon_base_url',
    'added_at'
  ])
}

function cleanProgressItem(item: Record<string, any>) {
  return pickFields(item, [
    'content_id',
    'content_type',
    'video_id',
    'season',
    'episode',
    'position',
    'duration',
    'last_watched'
  ])
}

function cleanHistoryItem(item: Record<string, any>) {
  return pickFields(item, [
    'content_id',
    'content_type',
    'title',
    'season',
    'episode',
    'watched_at'
  ])
}

async function pullLibrary(profileId: number, requireArray = false) {
  const items: Record<string, any>[] = []
  const limit = 500

  for (let page = 0; page < MAX_PAGE_ITERATIONS; page++) {
    const batch = await nuvioRpc('sync_pull_library', {
      p_profile_id: profileId,
      p_limit: limit,
      p_offset: page * limit
    })
    if (!Array.isArray(batch) && requireArray) {
      throw new Error('Nuvio returned an unexpected library response; nothing was merged.')
    }
    const rows = Array.isArray(batch) ? batch : []
    items.push(...rows)
    if (rows.length < limit) return items
  }

  throw new Error('Library export exceeded the 100,000-item safety limit.')
}

async function pullRestRows(path: 'addons' | 'plugins', profileId: number, requireArray = false) {
  const items: Record<string, any>[] = []
  const limit = 1000

  for (let page = 0; page < MAX_PAGE_ITERATIONS; page++) {
    const response = await nuvioRest(path, {
      select: '*',
      profile_id: `eq.${profileId}`,
      order: 'sort_order.asc',
      limit,
      offset: page * limit
    })
    if (!Array.isArray(response) && requireArray) {
      throw new Error(`Nuvio returned an unexpected ${path} response; nothing was merged.`)
    }
    const rows = Array.isArray(response) ? response : []
    items.push(...rows)
    if (rows.length < limit) return items
  }

  throw new Error(`${path === 'addons' ? 'Add-on' : 'Plugin'} export exceeded the 200,000-item safety limit.`)
}

async function pullWatchHistory(profileId: number) {
  const items: Record<string, any>[] = []
  const pageSize = 1000

  for (let page = 1; page <= MAX_PAGE_ITERATIONS; page++) {
    const batch = await nuvioRpc('sync_pull_watched_items', {
      p_profile_id: profileId,
      p_page: page,
      p_page_size: pageSize
    })
    const rows = Array.isArray(batch) ? batch : []
    items.push(...rows)
    if (rows.length < pageSize) return items
  }

  throw new Error('Watch history export exceeded the 200,000-item safety limit.')
}

async function discoverPlatformKeys(
  table: 'profile_settings_blobs' | 'home_catalog_settings',
  profileId: number,
  knownPlatforms: string[]
) {
  try {
    const response = await nuvioRest(table, {
      select: 'platform',
      profile_id: `eq.${profileId}`,
      order: 'platform.asc'
    })
    const discovered = (Array.isArray(response) ? response : [])
      .map(row => String(row?.platform || '').trim())
      .filter(Boolean)
    const sharedKey = knownPlatforms.includes('home_catalog_shared') ? 'home_catalog_shared' : null
    const basePlatforms = knownPlatforms.filter(platform => platform !== sharedKey)
    const extras = discovered
      .filter(platform => !knownPlatforms.includes(platform))
      .sort((left, right) => left.localeCompare(right))
    return Array.from(new Set([
      ...basePlatforms,
      ...extras,
      ...(sharedKey ? [sharedKey] : [])
    ]))
  } catch {
    addExportWarning('Nuvio could not list every saved app setting, so the standard TV, mobile, and desktop settings were checked instead.')
    return knownPlatforms
  }
}

async function pullPlatformSettings(
  rpcName: 'sync_pull_profile_settings_blob' | 'sync_pull_home_catalog_settings',
  profileId: number,
  platforms: string[]
) {
  const results: PlatformSettings[] = []

  for (const platform of platforms) {
    const response = await nuvioRpc(rpcName, {
      p_profile_id: profileId,
      p_platform: platform
    })
    const row = Array.isArray(response) ? response[0] : response
    if (isRecord(row) && isRecord(row.settings_json)) {
      results.push({ platform, settings: row.settings_json })
    }
  }

  return results
}

async function pullCurrentPlatformSettings(
  rpcName: 'sync_pull_profile_settings_blob' | 'sync_pull_home_catalog_settings',
  profileId: number,
  platform: string
) {
  const response = await nuvioRpc(rpcName, {
    p_profile_id: profileId,
    p_platform: platform
  })
  if (response == null || (Array.isArray(response) && response.length === 0)) return {}

  const row = Array.isArray(response) ? response[0] : response
  if (!isRecord(row)) {
    throw new Error(`Nuvio returned unexpected ${platform} settings; nothing was merged.`)
  }
  if (row.settings_json == null) return {}
  if (!isRecord(row.settings_json)) {
    throw new Error(`Nuvio returned unreadable ${platform} settings; nothing was merged.`)
  }
  return row.settings_json
}

function consolidatePlatformSettings(blobs: PlatformSettings[]) {
  const consolidated: PlatformSettings[] = []
  const indexes = new Map<string, number>()

  for (const blob of blobs) {
    const platform = blob.platform.trim()
    const existingIndex = indexes.get(platform)
    if (existingIndex === undefined) {
      indexes.set(platform, consolidated.length)
      consolidated.push({ platform, settings: deepMergeStaged({}, blob.settings) })
      continue
    }
    consolidated[existingIndex] = {
      platform,
      settings: deepMergeStaged(consolidated[existingIndex].settings, blob.settings)
    }
  }

  return consolidated
}

async function pullCollections(profileId: number, requireValid = false) {
  const response = await nuvioRpc('sync_pull_collections', { p_profile_id: profileId })
  const row = Array.isArray(response) ? response[0] : response
  if (isRecord(row) && Array.isArray(row.collections_json)) return row.collections_json
  if (requireValid) {
    throw new Error('Nuvio returned an unexpected collections response; nothing was merged.')
  }
  return []
}

async function exportCategory(key: CategoryKey, profile: NuvioProfile) {
  const profileId = Number(profile.profile_index)

  switch (key) {
    case 'profile':
      return cleanProfile(profile)
    case 'addons':
      return (await pullRestRows('addons', profileId)).map(cleanAddon)
    case 'plugins':
      return (await pullRestRows('plugins', profileId)).map(cleanPlugin)
    case 'library':
      return (await pullLibrary(profileId)).map(cleanLibraryItem)
    case 'watchProgress': {
      const rows = await nuvioRpc('sync_pull_watch_progress', {
        p_profile_id: profileId,
        p_since_last_watched: 0,
        p_limit: 100000
      })
      const progress = Array.isArray(rows) ? rows : []
      if (progress.length >= 100000) {
        throw new Error('Watch progress export reached the 100,000-item safety limit.')
      }
      return progress.map(cleanProgressItem)
    }
    case 'watchHistory':
      return (await pullWatchHistory(profileId)).map(cleanHistoryItem)
    case 'profileSettings': {
      const platforms = await discoverPlatformKeys(
        'profile_settings_blobs',
        profileId,
        ['tv', 'mobile', 'desktop']
      )
      return pullPlatformSettings('sync_pull_profile_settings_blob', profileId, platforms)
    }
    case 'homeCatalogSettings': {
      const platforms = await discoverPlatformKeys(
        'home_catalog_settings',
        profileId,
        ['tv', 'mobile', 'home_catalog_shared']
      )
      return pullPlatformSettings('sync_pull_home_catalog_settings', profileId, platforms)
    }
    case 'collections': {
      return pullCollections(profileId)
    }
  }
}

function safeFilename(value: string) {
  return value
    .normalize('NFKD')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase() || 'profile'
}

async function runExport() {
  if (busy.value || !isConnected.value) return
  const profile = exportProfile.value
  if (!profile) {
    exportError.value = 'Select a Nuvio profile.'
    return
  }
  if (!exportSelection.value.size) {
    exportError.value = 'Choose at least one type of data to include.'
    return
  }

  exportBusy.value = true
  exportError.value = ''
  exportStatus.value = ''
  exportWarnings.value = []
  exportProgress.current = 0
  exportProgress.total = 0

  try {
    const selectedCategories = CATEGORY_DEFINITIONS
      .map(({ key }) => key)
      .filter(key => exportSelection.value.has(key))
    const data: Partial<Record<CategoryKey, unknown>> = {}
    exportProgress.total = selectedCategories.length

    if (profile.uses_primary_addons && exportSelection.value.has('addons')) {
      addExportWarning(
        'This profile uses add-ons from Main profile. Back up Main profile if you also want a copy of those shared add-ons.'
      )
    }
    if (profile.uses_primary_plugins && exportSelection.value.has('plugins')) {
      addExportWarning(
        'This profile uses plugins from Main profile. Back up Main profile if you also want a copy of those shared plugins.'
      )
    }

    for (let index = 0; index < selectedCategories.length; index++) {
      const key = selectedCategories[index]
      exportProgress.current = index + 1
      exportStatus.value = `Saving ${index + 1} of ${selectedCategories.length}: ${categoryDefinition(key).label}…`
      data[key] = await exportCategory(key, profile)
    }

    const platforms = Array.from(new Set(
      [data.profileSettings, data.homeCatalogSettings]
        .flatMap(value => Array.isArray(value) ? value : [])
        .map(entry => isRecord(entry) ? String(entry.platform || '') : '')
        .filter(Boolean)
    ))

    const backup: ProfileBackup = {
      format: 'nuvio-profile-export',
      version: 1,
      apiVersion: '1.1',
      exportedAt: new Date().toISOString(),
      source: {
        profileIndex: Number(profile.profile_index),
        profileName: String(profile.name || `Profile ${profile.profile_index}`)
      },
      selectedCategories,
      ...(platforms.length ? { platformNamespaces: platforms } : {}),
      ...(exportWarnings.value.length ? { warnings: exportWarnings.value } : {}),
      data
    }

    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    const date = new Date().toISOString().slice(0, 10)
    const filename = `nuvio-${safeFilename(backup.source.profileName)}-${date}.json`
    link.href = url
    link.download = filename
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
    lastCreatedBackup.value = backup
    lastCreatedBackupName.value = filename

    exportStatus.value = `Export downloaded for ${backup.source.profileName}.`
  } catch (error) {
    exportStatus.value = ''
    exportError.value = `No file was downloaded. ${errorMessage(error)}`
  } finally {
    exportBusy.value = false
  }
}

function validateBackup(value: unknown): ProfileBackup {
  if (isRecord(value) && value.format === 'nuvio-configuration-profile') {
    throw new Error('This is a setup guide. Choose a private JSON backup created with Export instead.')
  }
  if (!isRecord(value) || value.format !== 'nuvio-profile-export') {
    throw new Error('This is not a Nuvio profile file.')
  }
  if (value.version !== 1) {
    throw new Error('This file was created by a newer version of the tool and cannot be opened yet.')
  }
  if (!isRecord(value.source)
    || !Number.isInteger(Number(value.source.profileIndex))
    || typeof value.source.profileName !== 'string') {
    throw new Error('The file has incomplete profile information.')
  }
  if (!isRecord(value.data)) {
    throw new Error('The data in this file could not be read.')
  }

  const data: Partial<Record<CategoryKey, unknown>> = {}
  for (const { key } of CATEGORY_DEFINITIONS) {
    if (!Object.prototype.hasOwnProperty.call(value.data, key)) continue
    const section = value.data[key]
    if (key === 'profile' && !isRecord(section)) {
      throw new Error('The saved profile information could not be read.')
    }
    if (ARRAY_CATEGORIES.has(key) && !Array.isArray(section)) {
      throw new Error(`${categoryDefinition(key).label} could not be read from this file.`)
    }
    if (ARRAY_CATEGORIES.has(key)
      && Array.isArray(section)
      && section.some(entry => !isRecord(entry))) {
      throw new Error(`${categoryDefinition(key).label} contains an item that could not be read.`)
    }
    if ((key === 'profileSettings' || key === 'homeCatalogSettings') && Array.isArray(section)) {
      const invalidPlatform = section.some(entry => (
        !isRecord(entry)
        || typeof entry.platform !== 'string'
        || !isRecord(entry.settings)
      ))
      if (invalidPlatform) {
        throw new Error(`${categoryDefinition(key).label} contains saved settings that could not be read.`)
      }
    }
    data[key] = section
  }

  const selectedCategories = CATEGORY_DEFINITIONS
    .map(({ key }) => key)
    .filter(key => Object.prototype.hasOwnProperty.call(data, key))
  if (!selectedCategories.length) {
    throw new Error('This file does not contain any data this tool can import.')
  }

  return {
    format: 'nuvio-profile-export',
    version: 1,
    apiVersion: typeof value.apiVersion === 'string' ? value.apiVersion : undefined,
    exportedAt: typeof value.exportedAt === 'string' ? value.exportedAt : '',
    source: {
      profileIndex: Number(value.source.profileIndex),
      profileName: value.source.profileName
    },
    selectedCategories,
    platformNamespaces: Array.isArray(value.platformNamespaces)
      ? value.platformNamespaces.filter((entry: unknown): entry is string => typeof entry === 'string')
      : undefined,
    warnings: Array.isArray(value.warnings)
      ? value.warnings.filter((entry: unknown): entry is string => typeof entry === 'string')
      : undefined,
    data
  }
}

async function loadImportFile(file?: File) {
  if (!file || busy.value || importReviewOpen.value) return

  readingFile.value = true
  importBackup.value = null
  importFileName.value = ''
  importSelection.value = new Set()
  importProfileId.value = ''
  showImportChoices.value = false
  clearImportResult()

  try {
    if (file.size > MAX_IMPORT_FILE_SIZE) throw new Error('The selected file is larger than the 50 MB safety limit.')
    const parsed = JSON.parse(await file.text())
    const backup = validateBackup(parsed)
    setLoadedBackup(backup, file.name)
  } catch (error) {
    importError.value = error instanceof SyntaxError
      ? 'This file is damaged or is not a Nuvio profile file.'
      : errorMessage(error)
  } finally {
    readingFile.value = false
    if (fileInput.value) fileInput.value.value = ''
  }
}

function setLoadedBackup(backup: ProfileBackup, filename: string) {
  importBackup.value = backup
  importFileName.value = filename
  restoreStrategy.value = 'merge'
  importSelection.value = new Set(backup.selectedCategories)
  importProfileId.value = ''
  importError.value = ''
  importResults.value = []
  importStatus.value = ''
  showImportChoices.value = false
  resetImportReview()
}

function useLastCreatedBackup() {
  if (!lastCreatedBackup.value) return
  setLoadedBackup(lastCreatedBackup.value, lastCreatedBackupName.value)
}

function handleFileInput(event: Event) {
  const input = event.target as HTMLInputElement
  void loadImportFile(input.files?.[0])
}

function handleDrop(event: DragEvent) {
  void loadImportFile(event.dataTransfer?.files?.[0])
}

function chunkArray<T>(items: T[], size: number) {
  const chunks: T[][] = []
  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size))
  }
  return chunks
}

async function importCategory(
  key: CategoryKey,
  value: unknown,
  destinationProfileId: number,
  strategy: RestoreStrategy
) {
  switch (key) {
    case 'profile': {
      if (!isRecord(value)) throw new Error('Invalid profile details.')
      const currentProfiles = await nuvioRpc('sync_pull_profiles')
      if (!Array.isArray(currentProfiles)) throw new Error('Could not load the current profile list.')
      const replacement = currentProfiles.map(profile => (
        Number(profile.profile_index) === destinationProfileId
          ? cleanProfile({ ...profile, ...value }, destinationProfileId)
          : cleanProfile(profile)
      ))
      if (!replacement.some(profile => Number(profile.profile_index) === destinationProfileId)) {
        throw new Error('The destination profile no longer exists.')
      }
      await nuvioRpc('sync_push_profiles', {
        p_client_max_profiles: 6,
        p_profiles: replacement
      })
      return 'Profile name, picture, and sharing choices imported.'
    }
    case 'addons': {
      const stagedItems = (value as Record<string, any>[]).map(cleanAddon)
      if (strategy === 'merge' && !stagedItems.length) {
        return 'No staged add-ons; existing add-ons were kept unchanged.'
      }
      const items = strategy === 'merge'
        ? mergeStagedRecords(
          (await pullRestRows('addons', destinationProfileId, true)).map(cleanAddon),
          stagedItems,
          addonMergeKey
        ).map((item, index) => ({ ...cleanAddon(item), sort_order: index }))
        : stagedItems
      await nuvioRpc('sync_push_addons', { p_profile_id: destinationProfileId, p_addons: items })
      if (strategy === 'merge') {
        return `Merged ${stagedItems.length} staged ${stagedItems.length === 1 ? 'add-on' : 'add-ons'} and kept the rest.`
      }
      return items.length ? `Imported ${items.length} add-ons.` : 'Removed existing add-ons because this file had none.'
    }
    case 'plugins': {
      const stagedItems = (value as Record<string, any>[]).map(cleanPlugin)
      if (strategy === 'merge' && !stagedItems.length) {
        return 'No staged plugins; existing plugins were kept unchanged.'
      }
      const items = strategy === 'merge'
        ? mergeStagedRecords(
          (await pullRestRows('plugins', destinationProfileId, true)).map(cleanPlugin),
          stagedItems,
          pluginMergeKey
        ).map((item, index) => ({ ...cleanPlugin(item), sort_order: index }))
        : stagedItems
      await nuvioRpc('sync_push_plugins', { p_profile_id: destinationProfileId, p_plugins: items })
      if (strategy === 'merge') {
        return `Merged ${stagedItems.length} staged ${stagedItems.length === 1 ? 'plugin' : 'plugins'} and kept the rest.`
      }
      return items.length ? `Imported ${items.length} plugins.` : 'Removed existing plugins because this file had none.'
    }
    case 'library': {
      const stagedItems = (value as Record<string, any>[]).map(cleanLibraryItem)
      if (strategy === 'merge' && !stagedItems.length) {
        return 'No staged library items; the existing library was kept unchanged.'
      }
      const items = strategy === 'merge'
        ? mergeStagedRecords(
          (await pullLibrary(destinationProfileId, true)).map(cleanLibraryItem),
          stagedItems,
          libraryMergeKey
        )
        : stagedItems
      await nuvioRpc('sync_push_library', { p_profile_id: destinationProfileId, p_items: items })
      if (strategy === 'merge') {
        return `Merged ${stagedItems.length} staged library ${stagedItems.length === 1 ? 'item' : 'items'} and kept the rest.`
      }
      return items.length ? `Imported ${items.length} library items.` : 'Cleared the library because this file had no saved items.'
    }
    case 'watchProgress': {
      const entries = (value as Record<string, any>[]).map(cleanProgressItem)
      const chunks = chunkArray(entries, 300)
      for (const chunk of chunks) {
        await nuvioRpc('sync_push_watch_progress', {
          p_profile_id: destinationProfileId,
          p_entries: chunk
        })
      }
      return entries.length ? `Added or updated ${entries.length} Continue Watching items.` : 'No Continue Watching items were in this file.'
    }
    case 'watchHistory': {
      const items = (value as Record<string, any>[]).map(cleanHistoryItem)
      const chunks = chunkArray(items, 500)
      for (const chunk of chunks) {
        await nuvioRpc('sync_push_watched_items', {
          p_profile_id: destinationProfileId,
          p_items: chunk
        })
      }
      return items.length ? `Added or updated ${items.length} watched items.` : 'No watched items were in this file.'
    }
    case 'profileSettings': {
      const stagedBlobs = value as PlatformSettings[]
      const blobs = strategy === 'merge'
        ? consolidatePlatformSettings(stagedBlobs).filter(blob => Object.keys(blob.settings).length > 0)
        : stagedBlobs
      if (strategy === 'merge' && !blobs.length) {
        return 'No staged app settings; existing app settings were kept unchanged.'
      }
      for (const blob of blobs) {
        const settings = strategy === 'merge'
          ? deepMergeStaged(
            await pullCurrentPlatformSettings(
              'sync_pull_profile_settings_blob',
              destinationProfileId,
              blob.platform
            ),
            blob.settings
          )
          : blob.settings
        await nuvioRpc('sync_push_profile_settings_blob', {
          p_profile_id: destinationProfileId,
          p_platform: blob.platform,
          p_settings_json: settings
        })
      }
      if (strategy === 'merge') {
        return `Merged staged app settings for ${blobs.length} ${blobs.length === 1 ? 'platform' : 'platforms'} and kept other settings.`
      }
      return blobs.length ? `Imported ${blobs.length} saved app settings.` : 'No app settings were in this file.'
    }
    case 'homeCatalogSettings': {
      const stagedBlobs = value as PlatformSettings[]
      const preparedBlobs = strategy === 'merge'
        ? consolidatePlatformSettings(stagedBlobs).filter(blob => Object.keys(blob.settings).length > 0)
        : [...stagedBlobs]
      if (strategy === 'merge' && !preparedBlobs.length) {
        return 'No staged home screen settings; existing layouts were kept unchanged.'
      }
      const blobs = preparedBlobs.sort((left, right) => (
        Number(left.platform === 'home_catalog_shared') - Number(right.platform === 'home_catalog_shared')
      ))
      for (const blob of blobs) {
        const settings = strategy === 'merge'
          ? deepMergeStaged(
            await pullCurrentPlatformSettings(
              'sync_pull_home_catalog_settings',
              destinationProfileId,
              blob.platform
            ),
            blob.settings
          )
          : blob.settings
        await nuvioRpc('sync_push_home_catalog_settings', {
          p_profile_id: destinationProfileId,
          p_platform: blob.platform,
          p_settings_json: settings
        })
      }
      if (strategy === 'merge') {
        return `Merged staged home screen settings for ${blobs.length} ${blobs.length === 1 ? 'platform' : 'platforms'} and kept other settings.`
      }
      return blobs.length ? `Imported ${blobs.length} saved home screen layouts.` : 'No home screen layouts were in this file.'
    }
    case 'collections': {
      const stagedCollections = value as Record<string, any>[]
      if (strategy === 'merge' && !stagedCollections.length) {
        return 'No staged collections; existing collections were kept unchanged.'
      }
      let collections = stagedCollections
      if (strategy === 'merge') {
        const currentCollections = await pullCollections(destinationProfileId, true)
        if (currentCollections.some(collection => !isRecord(collection))) {
          throw new Error('Nuvio returned unreadable collections; nothing was merged.')
        }
        collections = mergeStagedRecords(
          currentCollections as Record<string, any>[],
          stagedCollections,
          collectionMergeKey
        )
      }
      await nuvioRpc('sync_push_collections', {
        p_profile_id: destinationProfileId,
        p_collections_json: collections
      })
      if (strategy === 'merge') {
        return `Merged ${stagedCollections.length} staged ${stagedCollections.length === 1 ? 'collection' : 'collections'} and kept the rest.`
      }
      return collections.length ? `Imported ${collections.length} collections.` : 'Removed existing collections because this file had none.'
    }
  }
}

async function runImport() {
  if (busy.value || !isConnected.value) return
  const backup = importBackup.value
  if (!backup) {
    importError.value = 'Choose a Nuvio profile file first.'
    return
  }
  if (!selectedImportDefinitions.value.length) {
    importError.value = 'Choose at least one type of data to import.'
    return
  }
  if (!importReviewOpen.value) {
    importError.value = 'Review the import summary before continuing.'
    return
  }
  if (!importProfile.value) {
    importError.value = 'Choose the profile you want to import into.'
    return
  }

  importBusy.value = true
  importError.value = ''
  importResults.value = []
  importProgress.current = 0
  const destinationProfileId = Number(importProfileId.value)
  const strategy = restoreStrategy.value
  const keysToImport = IMPORT_ORDER.filter(key => importSelection.value.has(key) && backup.data[key] !== undefined)
  importProgress.total = keysToImport.length

  for (let index = 0; index < keysToImport.length; index++) {
    const key = keysToImport[index]
    const value = backup.data[key]
    const definition = categoryDefinition(key)
    importProgress.current = index + 1
    importStatus.value = `Importing ${index + 1} of ${keysToImport.length}: ${definition.label}…`

    try {
      const detail = await importCategory(key, value, destinationProfileId, strategy)
      importResults.value.push({ key, label: definition.label, status: 'success', detail })
    } catch (error) {
      importResults.value.push({
        key,
        label: definition.label,
        status: 'error',
        detail: errorMessage(error)
      })
    }
  }

  const failures = importResults.value.filter(result => result.status === 'error').length
  const successes = importResults.value.length - failures
  importStatus.value = failures
    ? `${successes} imported · ${failures} could not be imported. Successful changes were kept.`
    : `Import complete: ${successes} ${successes === 1 ? 'type of data' : 'types of data'} imported.`

  if (importResults.value.some(result => result.key === 'profile' && result.status === 'success')) {
    try {
      await loadProfiles()
    } catch {
      // The result list already records the completed profile update.
    }
  }

  resetImportReview()
  importBusy.value = false
  nextTick(() => resultHeading.value?.focus())
}
</script>

<template>
  <div class="wiki-tool not-prose profile-tool tool-stack">
    <ProfileNote v-if="configurationProfileError" tone="error">{{ configurationProfileError }}</ProfileNote>
    <section v-if="receivedConfigurationProfile" class="tool-panel tool-stack" aria-label="Shared setup plan">
      <div class="profile-toolbar">
        <h2>{{ receivedConfigurationProfile.name }}</h2>
        <div class="tool-group">
          <button type="button" class="tool-btn tool-btn--sm" :disabled="busy" @click="editReceivedConfigurationProfile">
            <Settings2 aria-hidden="true" /> Customize this plan
          </button>
          <button type="button" class="tool-btn tool-btn--quiet tool-btn--sm" @click="receivedConfigurationProfile = null">Dismiss</button>
        </div>
      </div>
      <p class="tool-muted">
        This setup guide is a checklist, not a backup. It won’t change your Nuvio account.
      </p>
      <div class="setup-summary">
        <div>
          <h3>Add-on order</h3>
          <ol v-if="receivedAddonLabels.length">
            <li v-for="(label, index) in receivedAddonLabels" :key="label">
              {{ label }}{{ receivedConfigurationProfile.addons[index].enabled ? '' : ' (disabled)' }}
            </li>
          </ol>
          <span v-else>No add-ons selected</span>
        </div>
        <div>
          <h3>Preferences</h3>
          <p>Device: {{ optionLabel(TARGET_OPTIONS, receivedConfigurationProfile.targetDevice) }}</p>
          <p>Up to {{ receivedConfigurationProfile.quality.maxResolution }}</p>
          <p>Subtitles: {{ optionLabel(LANGUAGE_OPTIONS, receivedConfigurationProfile.languages.primarySubtitle) }}</p>
          <p>Player: {{ optionLabel(PLAYER_ENGINE_OPTIONS, receivedConfigurationProfile.player.engine) }}</p>
        </div>
        <div v-if="receivedCredentialLabels.length">
          <h3>Connect on your device</h3>
          <p v-for="label in receivedCredentialLabels" :key="label">{{ label }}</p>
        </div>
      </div>
    </section>

    <ProfileMode label="Profile transfer mode" :options="modes" :selected="mode" :disabled="busy" @change="setMode" />

    <div class="profile-workspace account-first">
      <div class="tool-stack">
        <section class="tool-panel tool-stack" aria-label="Nuvio account">
          <h2 class="tool-group"><UserRound :size="18" aria-hidden="true" /> Nuvio account</h2>

          <form v-if="!isConnected" class="tool-stack" :aria-busy="authBusy" @submit.prevent="signIn">
            <p class="tool-hint">{{ mode === 'export' ? 'Sign in to choose a profile to back up.' : 'You can inspect a file before signing in.' }}</p>
            <label class="profile-field">
              <span>Email</span>
              <input
                v-model="authForm.email" class="tool-input" type="email" name="email"
                autocomplete="username" placeholder="you@example.com" :disabled="authBusy" required
              >
            </label>
            <label class="profile-field">
              <span>Password</span>
              <input
                v-model="authForm.password" class="tool-input" type="password"
                autocomplete="current-password" placeholder="Nuvio password" :disabled="authBusy" required
              >
            </label>
            <ProfileNote v-if="authError" tone="error">{{ authError }}</ProfileNote>
            <button type="submit" class="tool-btn tool-btn--primary" :disabled="authBusy">
              <LogIn aria-hidden="true" /> {{ authBusy ? 'Signing in…' : 'Sign in to Nuvio' }}
            </button>
          </form>
          <template v-else>
            <div role="status">
              <span class="tool-group connected"><CheckCircle2 :size="16" aria-hidden="true" /> Signed in</span>
              <p class="tool-hint">{{ authForm.email.trim() }}</p>
            </div>
            <button type="button" class="tool-btn" :disabled="busy" @click="disconnect">
              <LogOut aria-hidden="true" /> Disconnect
            </button>
          </template>
        </section>

        <div class="privacy">
          <LockKeyhole :size="16" aria-hidden="true" />
          <div>
            <strong>Keep backups private</strong>
            <p class="tool-hint">
              Exports omit passwords, sessions and PINs, but can include third-party keys. Store the file like a password.
            </p>
          </div>
        </div>
      </div>

      <section class="tool-panel tool-stack transfer-panel" :aria-label="mode === 'export' ? 'Export a profile' : 'Import a profile'">
        <template v-if="importReviewOpen && importBackup">
          <h2 ref="reviewHeading" tabindex="-1">Review {{ restoreStrategy === 'merge' ? 'clean merge' : 'complete rewrite' }}</h2>
          <dl class="profile-facts">
            <div><dt>Backup from</dt><dd>{{ importBackup.source.profileName }}</dd></div>
            <div><dt>Import into</dt><dd>{{ importProfileLabel }}</dd></div>
            <div><dt>Categories selected</dt><dd>{{ selection.size }} of {{ categories.length }}</dd></div>
          </dl>

          <ProfileNote v-if="replaceImportLabels.length" tone="warning" title="Selected data will be replaced">
            {{ replaceImportLabels.join(', ') }}. Back up the destination first if you need to keep its current data.
          </ProfileNote>
          <div v-if="combineImportLabels.length">
            <h3>{{ restoreStrategy === 'merge' ? 'Merge and keep other data' : 'Add or update' }}</h3>
            <p class="tool-muted">{{ combineImportLabels.join(', ') }}</p>
          </div>
          <div v-if="updateImportLabels.length">
            <h3>Update profile details</h3>
            <p class="tool-muted">{{ updateImportLabels.join(', ') }}</p>
          </div>
          <ProfileNote v-if="emptyReplaceDefinitions.length" tone="warning" title="This backup contains empty lists">
            {{ emptyReplaceDefinitions.map(item => item.label).join(', ') }} will be cleared on {{ importProfileLabel }}.
          </ProfileNote>
          <ProfileNote v-if="progressMayAffectHistory" tone="warning">
            Nearly finished titles may be marked watched even though you skipped watch history.
          </ProfileNote>
          <p class="tool-hint">Only the selected categories will be imported. If a category fails, successful changes will remain.</p>

          <div v-if="importBusy" class="progress" role="status">
            <progress aria-label="Import progress" :value="importProgress.current" :max="importProgress.total"></progress>
            <span>{{ importStatus }}</span>
          </div>
          <ProfileNote v-if="importError" tone="error">{{ importError }}</ProfileNote>
          <div class="profile-toolbar profile-rule">
            <button type="button" class="tool-btn" :disabled="importBusy" @click="goBack">Go back</button>
            <button
              type="button" class="tool-btn" :class="restoreStrategy === 'replace' ? 'tool-btn--danger' : 'tool-btn--primary'"
              :disabled="importBusy || !isConnected || !importProfile" @click="runImport"
            >
              <Upload aria-hidden="true" /> {{ importBusy ? 'Importing…' : `Import to ${importProfileLabel}` }}
            </button>
          </div>
        </template>

        <template v-else>
          <template v-if="mode === 'export'">
            <h2>Back up a profile</h2>
            <label class="profile-field">
              <span>Profile to export</span>
              <select
                v-model.number="exportProfileId" class="tool-input" :disabled="!isConnected || busy"
                @change="clearExportResult"
              >
                <option v-if="!isConnected" :value="exportProfileId">Sign in to load profiles</option>
                <template v-else>
                  <option
                    v-for="item in profiles" :key="item.profile_index" :value="Number(item.profile_index)"
                  >{{ profileOptionLabel(item) }}</option>
                </template>
              </select>
            </label>
            <ProfileNote v-if="inherited" tone="warning" title="Shared items aren’t included">
              This profile uses {{ inherited }} from Main profile. Back up Main profile separately to include them.
            </ProfileNote>
          </template>
          <template v-else>
            <h2>Restore a backup</h2>
            <div v-if="importResults.length" class="tool-stack">
              <div ref="resultHeading" tabindex="-1" role="status" :class="{ 'profile-error': hasFailures }"><strong>{{ importStatus }}</strong></div>
              <ul class="results">
                <li v-for="result in importResults" :key="result.key" :class="result.status">
                  <component :is="result.status === 'success' ? CheckCircle2 : CircleAlert" :size="16" aria-hidden="true" />
                  <div>
                    <strong>{{ result.label }}{{ result.status === 'error' ? ': not imported' : '' }}</strong>
                    <p class="tool-hint">{{ result.detail }}</p>
                  </div>
                </li>
              </ul>
            </div>

            <div v-if="lastCreatedBackup" class="profile-toolbar">
              <p>Recent export: <strong>{{ lastCreatedBackup.source.profileName }}</strong></p>
              <button type="button" class="tool-btn tool-btn--sm" :disabled="busy" @click="useLastCreatedBackup">Use this export</button>
            </div>
            <input ref="fileInput" type="file" accept=".json,application/json" hidden aria-label="Nuvio backup file" :disabled="busy" @change="handleFileInput">
            <button
              type="button" class="dropzone" :disabled="busy" @click="fileInput?.click()"
              @dragover.prevent @drop.prevent="handleDrop"
            >
              <FileJson :size="24" aria-hidden="true" />
              <span>{{ readingFile ? 'Reading file…' : importFileName || 'Choose or drop a backup' }}</span>
              <span class="tool-hint">{{ importFileName ? 'Choose a different file' : 'Nuvio profile JSON · Up to 50 MB' }}</span>
            </button>
            <p class="tool-hint">Only open backups you trust. The file is read on this device. Nothing is imported until you confirm.</p>
            <ProfileNote v-if="importError" tone="error">{{ importError }}</ProfileNote>

            <template v-if="importBackup">
              <dl class="profile-facts">
                <div><dt>Backup from</dt><dd>{{ importBackup.source.profileName }}</dd></div>
                <div><dt>Created</dt><dd>{{ importBackup.exportedAt ? new Date(importBackup.exportedAt).toLocaleString() : 'Unknown date' }}</dd></div>
              </dl>
              <ProfileNote v-if="importBackup.warnings?.length" tone="warning" title="Backup notes">
                <p v-for="(warning, index) in importBackup.warnings" :key="index">{{ warning }}</p>
              </ProfileNote>

              <label class="profile-field">
                <span>Import into</span>
                <select v-model="importProfileId" class="tool-input" :disabled="!isConnected || busy" @change="clearImportResult">
                  <option value="" disabled>{{ isConnected ? 'Choose a profile…' : 'Sign in to load profiles' }}</option>
                  <option
                    v-for="item in profiles" :key="item.profile_index" :value="Number(item.profile_index)"
                  >{{ profileOptionLabel(item) }}</option>
                </select>
              </label>
              <fieldset :disabled="busy">
                <legend>How should Nuvio apply the backup?</legend>
                <label class="profile-check">
                  <input type="radio" name="restore-strategy" value="merge" :checked="restoreStrategy === 'merge'" @change="setRestoreStrategy('merge')">
                  <span>
                    <strong>Clean merge</strong> <span class="strategy-label">Recommended</span>
                    <span class="tool-hint">Add or update selected data and keep the rest. Empty lists make no changes.</span>
                  </span>
                </label>
                <label class="profile-check">
                  <input type="radio" name="restore-strategy" value="replace" :checked="restoreStrategy === 'replace'" @change="setRestoreStrategy('replace')">
                  <span>
                    <strong>Complete rewrite</strong> <span class="strategy-label destructive">Destructive</span>
                    <span class="tool-hint">Replace selected add-ons, plugins, library, collections and settings blocks. Empty lists clear existing items.</span>
                  </span>
                </label>
                <p class="tool-hint fixed-behavior">Progress and watch history always merge. Profile details update only the fields in the backup.</p>
              </fieldset>
            </template>
          </template>

          <div v-if="mode === 'export' || importBackup" class="tool-stack profile-rule">
            <button
              type="button" class="choice-toggle" :aria-expanded="showChoices"
              :disabled="busy" @click="showChoices = !showChoices"
            >
              <strong>Data to {{ mode }}</strong>
              <span class="tool-hint">{{ selection.size }} of {{ categories.length }} selected</span>
              <ChevronDown :size="17" aria-hidden="true" />
            </button>
            <p v-if="!showChoices && mode === 'export'" class="tool-hint">
              Open this list to choose categories. Nuvio detects settings for desktop, phone and TV automatically.
            </p>

            <fieldset v-if="showChoices" :disabled="busy" aria-label="Transfer categories">
              <div class="tool-group">
                <button type="button" class="tool-btn tool-btn--sm" :disabled="selection.size === categories.length" @click="setSelection(new Set(categories.map(item => item.key)))">Select all</button>
                <button type="button" class="tool-btn tool-btn--sm" :disabled="!selection.size" @click="setSelection(new Set())">Clear all</button>
              </div>
              <div class="category-grid">
                <label v-for="item in categories" :key="item.key" class="profile-check">
                  <input type="checkbox" :checked="selection.has(item.key)" @change="toggleCategory(item.key)">
                  <span>
                    <strong>{{ item.label }}</strong>
                    <span v-if="mode === 'import' && importBackup" class="tool-hint">
                      {{ categoryCount(item.key, importBackup.data[item.key]) }} · {{ behaviorLabel(item.behavior) }}
                    </span>
                    <span v-else class="tool-hint">{{ item.description }}</span>
                  </span>
                </label>
              </div>
            </fieldset>
            <p v-if="!selection.size" class="tool-hint" role="status">Choose at least one category to continue.</p>
          </div>

          <template v-if="mode === 'export'">
            <ProfileNote v-if="exportError" tone="error">{{ exportError }}</ProfileNote>
            <ProfileNote v-if="exportWarnings.length" tone="warning" title="Export notes">
              <p v-for="warning in exportWarnings" :key="warning">{{ warning }}</p>
            </ProfileNote>
            <div v-if="exportBusy" class="progress" role="status">
              <progress aria-label="Export progress" :value="exportProgress.current" :max="exportProgress.total"></progress>
              <span>{{ exportStatus }}</span>
            </div>
            <ProfileNote v-else-if="exportStatus" tone="success">{{ exportStatus }}</ProfileNote>

            <div class="profile-toolbar profile-rule">
              <span class="tool-hint">Downloads a JSON file without changing Nuvio.</span>
              <button
                type="button" class="tool-btn tool-btn--primary"
                :disabled="!isConnected || busy || !exportProfile || !selection.size" @click="runExport"
              ><Download aria-hidden="true" /> {{ exportBusy ? 'Exporting…' : 'Download export' }}</button>
            </div>
            <div v-if="lastCreatedBackup" class="tool-stack profile-rule">
              <h3>Share a setup, not a backup</h3>
              <p class="tool-hint">
                Create a draft from recognized add-ons and their order in the latest export for {{ lastCreatedBackup.source.profileName }}.
                URLs, account data, private settings and credentials stay out.
              </p>
              <button type="button" class="tool-btn" :disabled="busy" @click="createSafeShareDraft">
                Create safe share profile <ArrowRight aria-hidden="true" />
              </button>
            </div>
          </template>
          <template v-else-if="importBackup">
            <ProfileNote v-if="progressMayAffectHistory" tone="warning" title="Continue watching can also update history">
              Nuvio may mark nearly finished titles as watched even if you skip watch history.
            </ProfileNote>
            <div class="profile-toolbar profile-rule">
              <span class="tool-hint">{{ importProfile ? 'Review before making changes.' : 'Choose a destination profile to continue.' }}</span>
              <button
                ref="reviewButton" type="button" class="tool-btn"
                :class="restoreStrategy === 'replace' ? 'tool-btn--danger' : 'tool-btn--primary'"
                :disabled="!isConnected || busy || !selection.size || !importProfile" @click="openImportReview"
              >
                {{ restoreStrategy === 'merge' ? 'Review clean merge' : 'Review complete rewrite' }} <ArrowRight aria-hidden="true" />
              </button>
            </div>
          </template>
        </template>
      </section>
    </div>
  </div>
</template>

<style scoped>
.transfer-panel { container: transfer / inline-size; }
.privacy { display: flex; align-items: flex-start; gap: 10px; padding-inline: 8px; }
.privacy svg { flex: none; margin-top: 2px; color: var(--color-fd-muted-foreground); }
.privacy p { margin-top: 4px; }
.connected, .success svg { color: var(--tool-success); }
.connected { margin-bottom: 4px; font-weight: 500; }
.choice-toggle {
  display: grid;
  align-items: center;
  gap: 4px 12px;
  grid-template-columns: minmax(0, 1fr) auto auto;
  text-align: start;
  min-height: 36px;
}
.choice-toggle:hover, .choice-toggle[aria-expanded="true"] { color: var(--color-fd-primary); }
.choice-toggle[aria-expanded="true"] svg { transform: rotate(180deg); }
.category-grid, .setup-summary {
  display: grid;
  margin-top: 12px;
  grid-template-columns: minmax(0, 1fr);
  gap: 8px 20px;
}
.setup-summary { margin-top: 0; gap: 16px; }
.setup-summary h3 { margin-bottom: 6px; }
.setup-summary ol { list-style: decimal; margin: 0; padding-inline-start: 20px; }
.dropzone {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 20px;
  border: 1px dashed color-mix(in srgb, var(--color-fd-muted-foreground) 70%, var(--color-fd-border));
  border-radius: 10px;
  font-weight: 500;
}
.dropzone svg { color: var(--color-fd-primary); }
.dropzone:enabled:hover { background: var(--color-fd-accent); border-color: var(--color-fd-primary); }
.dropzone .tool-hint { font-weight: 400; }
legend { font-size: 15px; font-weight: 600; }
.strategy-label {
  display: inline-block;
  padding-inline-start: 4px;
  color: var(--tool-success);
  font-size: 12px;
  font-weight: 500;
}
.strategy-label.destructive, .error svg, .error strong { color: var(--tool-danger); }
.fixed-behavior { margin-top: 10px; }
.progress { display: grid; gap: 8px; }
progress { width: 100%; }
.results { list-style: none; margin: 0; padding: 0; }
.results li { display: flex; gap: 8px; }
.results li + li { margin-top: 12px; }
.results svg { flex: none; margin-top: 2px; }
[tabindex="-1"] { scroll-margin-block-start: 128px; }
@container profile-tool (min-width: 680px) {
  .setup-summary { grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); }
}
@container transfer (min-width: 470px) {
  .category-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@container transfer (max-width: 340px) {
  .choice-toggle { grid-template-columns: minmax(0, 1fr) auto; }
  .choice-toggle svg { grid-area: 1 / 2 / 3; }
  .profile-toolbar .tool-btn { width: 100%; }
}
</style>
