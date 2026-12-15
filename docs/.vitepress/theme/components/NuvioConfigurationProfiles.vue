<script setup lang="ts">
import { computed, nextTick, onActivated, onMounted, ref, watch } from 'vue'
import { withBase } from 'vitepress'
import {
  ArrowRight, AudioLines, Box, Cable, Clapperboard, Download, ExternalLink, FolderOpen,
  Gauge, KeyRound, Languages, Link2, ListOrdered, Monitor, PanelsTopLeft, PlayCircle,
  Plus, RotateCcw, Settings2, ShieldCheck, SlidersHorizontal, Sparkles, Tv, Wifi
} from '@lucide/vue'
import {
  ADDON_CATALOG, CONFIGURATION_PRESETS, CREDENTIAL_CATALOG,
  CONFIGURATION_PROFILE_DRAFT_STORAGE_KEY, PROFILE_TRANSFER_STORAGE_KEY,
  createConfigurationProfileDownload, createDefaultConfigurationProfile,
  normalizeConfigurationProfile, serializeConfigurationProfile, validateConfigurationProfile,
  type ConfigurationPreset, type ConfigurationProfile, type CuratedAddonId, type SourcePriorityId
} from './configurationProfiles'
import {
  LANGUAGE_OPTIONS, PLAYER_ENGINE_OPTIONS, TARGET_OPTIONS, optionLabel, type FilterOption
} from './profile-tools/choices'
import OrderButtons from './profile-tools/OrderButtons.vue'
import ProfileMode from './profile-tools/ProfileMode.vue'
import ProfileNote from './profile-tools/ProfileNote.vue'
import ProfileSelect from './profile-tools/ProfileSelect.vue'
import SetupSection from './profile-tools/SetupSection.vue'
import SetupShareLink from './profile-tools/SetupShareLink.vue'
import './profile-tools/profile.css'

const props = defineProps<{ standalone?: boolean }>()

type Share = { code: string; expiresAt: string }
type DraftChoice = Pick<ConfigurationPreset, 'profile' | 'label'> | 'reset'
const modes = [
  { value: 'builder', label: 'Build a profile', icon: Settings2 },
  { value: 'receiver', label: 'Use a code', icon: FolderOpen }
] as const
const presetIcons = {
  'android-tv': Tv,
  torbox: Box,
  'usenet-first': Cable,
  anime: Sparkles,
  dutch: Languages,
  'low-bandwidth': Wifi,
  '4k-remux': Clapperboard,
  'family-friendly': ShieldCheck
}

const SOURCE_OPTIONS: FilterOption[] = [
  { value: 'usenet', label: 'Usenet' },
  { value: 'debrid', label: 'Debrid' },
  { value: 'p2p', label: 'P2P' },
  { value: 'direct', label: 'Direct links' }
]

const RESOLUTION_OPTIONS: FilterOption[] = [
  { value: '2160p', label: '4K / 2160p' },
  { value: '1080p', label: '1080p' },
  { value: '720p', label: '720p' },
  { value: '480p', label: '480p' }
]

const SUBTITLE_VISIBILITY_OPTIONS: FilterOption[] = [
  { value: 'automatic', label: 'Automatic' },
  { value: 'always', label: 'Always show' },
  { value: 'forced-only', label: 'Forced only' },
  { value: 'off', label: 'Off by default' }
]

const SELECTION_MODE_OPTIONS: FilterOption[] = [
  { value: 'automatic', label: 'Automatic' },
  { value: 'ask', label: 'Ask every time' },
  { value: 'first-match', label: 'First matching source' }
]

const ADDON_SUBTITLE_STARTUP_OPTIONS: FilterOption[] = [
  { value: 'fast', label: 'Fast startup' },
  { value: 'preferred', label: 'Preferred languages only' },
  { value: 'all', label: 'All add-on subtitles' }
]

const BUFFER_OPTIONS: FilterOption[] = [
  { value: 'low-memory', label: 'Low memory' },
  { value: 'balanced', label: 'Balanced' },
  { value: 'high-bitrate', label: 'High bitrate' },
  { value: 'remux', label: 'High-bitrate remux' }
]

const HARDWARE_DECODING_OPTIONS: FilterOption[] = [
  { value: 'auto', label: 'Automatic' },
  { value: 'hardware', label: 'Hardware (direct)' },
  { value: 'hardware-copy', label: 'Hardware (copy)' },
  { value: 'software', label: 'Software decoding' }
]

const THEME_OPTIONS: FilterOption[] = [
  { value: 'system', label: 'Follow device' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' }
]

const HOME_LAYOUT_OPTIONS: FilterOption[] = [
  { value: 'compact', label: 'Compact' },
  { value: 'balanced', label: 'Balanced' },
  { value: 'cinematic', label: 'Cinematic' },
  { value: 'family', label: 'Family' }
]

const EXCLUDED_TAG_OPTIONS: FilterOption[] = [
  { value: 'cam', label: 'CAM' },
  { value: 'telesync', label: 'Telesync' },
  { value: 'screener', label: 'Screener' },
  { value: '3d', label: '3D' },
  { value: 'hdr', label: 'HDR' },
  { value: 'dolby-vision', label: 'Dolby Vision' },
  { value: 'remux', label: 'Remux' },
  { value: 'dubbed', label: 'Dubbed' },
  { value: 'x264', label: 'H.264 / x264' },
  { value: 'x265', label: 'HEVC / x265' },
  { value: 'av1', label: 'AV1' },
  { value: 'low-seeders', label: 'Low seeders' }
]

const playerOptions = [
  { key: 'autoPlayNext', label: 'Play the next episode automatically' },
  { key: 'reuseLastLink', label: 'Try the previous link when resuming' },
  { key: 'tunneledPlayback', label: 'Use tunneled playback on supported Android TVs' },
  { key: 'useLibass', label: 'Use libass for styled ASS/SSA subtitles' }
] as const
const interfaceOptions = [
  { key: 'contentWarnings', label: 'Show content warnings when available' },
  { key: 'hideSpoilers', label: 'Blur artwork for unwatched episodes' },
  { key: 'autoplayTrailers', label: 'Play trailers automatically' }
] as const

const mode = ref<'builder' | 'receiver'>('builder')
const profile = ref(createDefaultConfigurationProfile())
const nameInput = ref<HTMLInputElement | null>(null)
const codeInput = ref<HTMLInputElement | null>(null)
const selectedAddonId = ref<CuratedAddonId | ''>('')
const pendingReplacement = ref<DraftChoice | null>(null)
const cancelReplacement = ref<HTMLButtonElement | null>(null)
const draftUnavailable = ref(false)
const created = ref<Share | null>(null)
const shareBusy = ref(false)
const shareError = ref('')
// The share server accepts six symbols, excluding easily confused I, O, 0, and 1.
const shareCodePattern = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/
const enteredCode = ref('')
const opened = ref<(Share & { profile: ConfigurationProfile }) | null>(null)
const loadBusy = ref(false)
const loadError = ref('')
const transferError = ref('')
const checkedCredentials = ref<string[]>([])

const preset = computed(() => CONFIGURATION_PRESETS.find(item => item.id === profile.value.presetId))
const availableAddons = computed(() => ADDON_CATALOG.filter(
  entry => !profile.value.addons.some(addon => addon.id === entry.id)
))
const availableSources = computed(() => SOURCE_OPTIONS.filter(
  source => !profile.value.sourcePriority.some(id => id === source.value)
))
const validation = computed(() => validateConfigurationProfile(profile.value))
const nameInvalid = computed(() => !validation.value.valid && validation.value.errors[0]?.startsWith('$.name'))
const sizeInvalid = computed(() => !validation.value.valid && validation.value.errors[0]?.startsWith('$.quality.maxSizeGb'))
const shareRequirement = computed(() => {
  if (nameInvalid.value || profile.value.name.trim().length < 2) return 'Use a profile name with at least two characters and no private details.'
  if (sizeInvalid.value) return 'Choose a file size between 0.25 and 500 GB in Quality.'
  if (!validation.value.valid) return 'Check your profile settings.'
  if (!profile.value.addons.length) return 'Add at least one add-on or choose a preset to create a code.'
  return ''
})

const receivedCredentials = computed(() => CREDENTIAL_CATALOG.filter(credential =>
  opened.value?.profile.credentials.includes(credential.serviceId)
))
const summary = computed(() => {
  const item = opened.value?.profile
  if (!item) return []
  const { quality, languages, player } = item
  return [
    {
      title: 'Device and sources', icon: Monitor,
      lines: [
        optionLabel(TARGET_OPTIONS, item.targetDevice),
        item.sourcePriority.map(id => optionLabel(SOURCE_OPTIONS, id)).join(' → '),
        `Theme: ${optionLabel(THEME_OPTIONS, item.interface.theme)}`,
        `Home: ${optionLabel(HOME_LAYOUT_OPTIONS, item.interface.homeLayout)}`,
        ...interfaceOptions.map(({ key, label }) => `${label}: ${item.interface[key] ? 'Yes' : 'No'}`)
      ]
    },
    {
      title: 'Quality', icon: Gauge,
      lines: [
        `Up to ${optionLabel(RESOLUTION_OPTIONS, quality.maxResolution)}, ${quality.maxSizeGb} GB`,
        quality.preferHdr ? 'Prefer HDR' : 'HDR not prioritized',
        quality.allowDolbyVision ? 'Dolby Vision allowed' : 'Dolby Vision excluded',
        quality.allowRemux ? 'Remux allowed' : 'Remux excluded',
        `Excluded tags: ${quality.excludedTags.map(id => optionLabel(EXCLUDED_TAG_OPTIONS, id)).join(', ') || 'None'}`
      ]
    },
    {
      title: 'Audio and subtitles', icon: AudioLines,
      lines: [
        `Audio: ${optionLabel(LANGUAGE_OPTIONS, languages.primaryAudio)}`,
        `Audio fallback: ${optionLabel(LANGUAGE_OPTIONS, languages.secondaryAudio)}`,
        `Subtitles: ${optionLabel(LANGUAGE_OPTIONS, languages.primarySubtitle)}`,
        `Subtitle fallback: ${optionLabel(LANGUAGE_OPTIONS, languages.secondarySubtitle)}`,
        `Visibility: ${optionLabel(SUBTITLE_VISIBILITY_OPTIONS, languages.subtitleVisibility)}`,
        languages.preferForced ? 'Prefer forced subtitles' : 'Forced subtitles not prioritized',
        languages.onlyPreferred ? 'Show only preferred languages' : 'Show other languages too'
      ]
    },
    {
      title: 'Player', icon: PlayCircle,
      lines: [
        `Engine: ${optionLabel(PLAYER_ENGINE_OPTIONS, player.engine)}`,
        `Stream selection: ${optionLabel(SELECTION_MODE_OPTIONS, player.selectionMode)}`,
        `Buffer: ${optionLabel(BUFFER_OPTIONS, player.bufferProfile)}`,
        `Decoding: ${optionLabel(HARDWARE_DECODING_OPTIONS, player.hardwareDecoding)}`,
        `Add-on subtitles: ${optionLabel(ADDON_SUBTITLE_STARTUP_OPTIONS, player.addonSubtitleStartup)}`,
        ...playerOptions.map(({ key, label }) => `${label}: ${player[key] ? 'Yes' : 'No'}`)
      ]
    }
  ]
})

function addonDetails(id: CuratedAddonId) {
  // IDs in drafts and received profiles are validated against this catalog.
  return ADDON_CATALOG.find(entry => entry.id === id)!
}

function replaceDraft(next: DraftChoice, confirmed = false) {
  const start = preset.value?.profile ?? createDefaultConfigurationProfile()
  const draft = next === 'reset' ? createDefaultConfigurationProfile() : normalizeConfigurationProfile(next.profile)
  const current = validation.value.valid ? JSON.stringify(validation.value.profile) : null
  if (!confirmed && current !== JSON.stringify(start) && current !== JSON.stringify(draft)) {
    pendingReplacement.value = next
    nextTick(() => cancelReplacement.value?.focus())
    return
  }
  profile.value = draft
  selectedAddonId.value = ''
  pendingReplacement.value = null
  if (confirmed) nextTick(() => nameInput.value?.focus())
}

function addAddon() {
  const id = selectedAddonId.value
  if (!id || !availableAddons.value.some(addon => addon.id === id)) return
  profile.value.addons.push({ id, enabled: true })
  selectedAddonId.value = ''
}

function addSource(id: string) {
  if (availableSources.value.some(source => source.value === id)) {
    profile.value.sourcePriority.push(id as SourcePriorityId)
  }
}

function move<T>(items: T[], index: number, direction: -1 | 1) {
  const next = index + direction
  if (next < 0 || next >= items.length) return
  const [moved] = items.splice(index, 1)
  items.splice(next, 0, moved)
}

function saveDraft() {
  if (!validation.value.valid) return
  try {
    localStorage.setItem(CONFIGURATION_PROFILE_DRAFT_STORAGE_KEY, serializeConfigurationProfile(profile.value))
    draftUnavailable.value = false
  } catch {
    draftUnavailable.value = true
  }
}

function restoreLocalDraft() {
  try {
    const saved = localStorage.getItem(CONFIGURATION_PROFILE_DRAFT_STORAGE_KEY)
    if (saved) profile.value = normalizeConfigurationProfile(JSON.parse(saved))
  } catch {
    draftUnavailable.value = true
  }
}

function receiveDraft() {
  try {
    const incoming = sessionStorage.getItem(CONFIGURATION_PROFILE_DRAFT_STORAGE_KEY)
    if (!incoming) return
    sessionStorage.removeItem(CONFIGURATION_PROFILE_DRAFT_STORAGE_KEY)
    const draft = normalizeConfigurationProfile(JSON.parse(incoming))
    changeMode('builder')
    // Check an existing draft after Vue has finished restoring it on first mount.
    nextTick(() => replaceDraft({ label: draft.name, profile: draft }))
  } catch {
    draftUnavailable.value = true
  }
}

function updateCodeUrl(code?: string) {
  if (!props.standalone) return
  const url = new URL(window.location.href)
  if (code) url.searchParams.set('code', code)
  else url.searchParams.delete('code')
  if (url.href !== window.location.href) history.replaceState(history.state, '', url)
}

function changeMode(next: 'builder' | 'receiver') {
  mode.value = next
  pendingReplacement.value = null
  loadError.value = ''
  transferError.value = ''
  updateCodeUrl(next === 'receiver' ? opened.value?.code : undefined)
}

function clearLookup() {
  if (opened.value) updateCodeUrl()
  opened.value = null
  checkedCredentials.value = []
  transferError.value = ''
  loadError.value = ''
}

async function loadSharedProfile() {
  if (loadBusy.value) return
  const code = enteredCode.value.trim().toUpperCase()
  enteredCode.value = code
  clearLookup()
  if (!shareCodePattern.test(code)) {
    loadError.value = 'Enter a six-character share code. Codes don’t contain I, O, 0 or 1.'
    codeInput.value?.focus()
    return
  }
  loadBusy.value = true
  try {
    const response = await fetch(withBase(`/api/setup-profiles/${encodeURIComponent(code)}`), {
      headers: { Accept: 'application/json' }
    })
    const body = await response.json().catch(() => null)
    if (!response.ok) throw new Error(body?.error || 'This setup code is invalid or has expired.')
    opened.value = {
      profile: normalizeConfigurationProfile(body?.profile ?? body?.data ?? body),
      code,
      expiresAt: String(body?.expiresAt || body?.expires_at || '')
    }
    updateCodeUrl(code)
  } catch (error) {
    loadError.value = error instanceof Error ? error.message : 'Could not open this setup.'
  } finally {
    loadBusy.value = false
  }
}

async function createShareCode() {
  if (shareRequirement.value || shareBusy.value || !validation.value.valid) return
  const submitted = profile.value
  shareBusy.value = true
  shareError.value = ''
  try {
    const response = await fetch(withBase('/api/setup-profiles'), {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ profile: validation.value.profile })
    })
    const body = await response.json().catch(() => null)
    if (!response.ok) throw new Error(body?.error || 'The share code could not be created.')
    // A transfer can replace the draft while this tool is kept alive.
    if (submitted !== profile.value) return
    const code = String(body?.code || '').toUpperCase()
    if (!shareCodePattern.test(code)) throw new Error('The server did not return a share code.')
    created.value = { code, expiresAt: String(body?.expiresAt || body?.expires_at || '') }
  } catch (error) {
    if (submitted === profile.value) shareError.value = error instanceof Error ? error.message : 'The share code could not be created.'
  } finally {
    shareBusy.value = false
  }
}

function downloadProfile(item: ConfigurationProfile) {
  const file = createConfigurationProfileDownload(item)
  const url = URL.createObjectURL(new Blob([file.contents], { type: file.mimeType }))
  const link = document.createElement('a')
  link.href = url
  link.download = file.filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

function customizeCopy() {
  if (!opened.value) return
  const original = opened.value.profile
  const name = `${Array.from(original.name).slice(0, 55).join('')} copy`
  changeMode('builder')
  replaceDraft({ label: name, profile: { ...original, name } })
  if (!pendingReplacement.value) nextTick(() => nameInput.value?.focus())
}

function openInProfileTransfer() {
  if (!opened.value) return
  try {
    sessionStorage.setItem(PROFILE_TRANSFER_STORAGE_KEY, serializeConfigurationProfile(opened.value.profile))
  } catch {
    transferError.value = 'Your browser blocked temporary storage. Allow session storage to pass this plan to Profile Transfer.'
    return
  }
  window.location.assign(withBase('/tools#profile-transfer'))
}

watch(profile, () => {
  created.value = null
  shareError.value = ''
  pendingReplacement.value = null
  saveDraft()
}, { deep: true })

onMounted(() => {
  restoreLocalDraft()
  if (!props.standalone) {
    receiveDraft()
    return
  }
  const pathCode = window.location.pathname.match(/\/setup\/([A-Za-z0-9_-]+)\/?$/)?.[1]
  const code = new URL(window.location.href).searchParams.get('code') || pathCode
  if (code) {
    mode.value = 'receiver'
    enteredCode.value = code
    void loadSharedProfile()
  }
})

// A handoff from Profile Transfer can arrive while the editor is kept alive.
// Do not replace an in-progress edit with an older draft on ordinary tab changes.
onActivated(() => {
  if (!props.standalone) receiveDraft()
})
</script>

<template>
  <div class="wiki-tool not-prose profile-tool tool-stack">
    <div class="profile-toolbar">
      <ProfileMode
        label="Configuration profile mode" :options="modes" :selected="mode"
        :disabled="shareBusy || loadBusy" @change="changeMode"
      />
      <div v-if="mode === 'builder'" class="tool-group">
        <span class="tool-hint">{{ draftUnavailable ? 'Storage unavailable' : 'Local draft' }}</span>
        <button type="button" class="tool-btn tool-btn--quiet tool-btn--sm" :disabled="shareBusy" @click="replaceDraft('reset')">
          <RotateCcw aria-hidden="true" /> Reset
        </button>
      </div>
    </div>

    <div v-if="mode === 'builder'" class="profile-workspace">
      <fieldset class="tool-panel editor" aria-label="Profile settings" :disabled="shareBusy">
        <div class="tool-stack basics">
          <h2>Start with a preset</h2>
          <div class="presets">
            <button
              v-for="item in CONFIGURATION_PRESETS" :key="item.id"
              type="button" :aria-pressed="item.id === profile.presetId" :title="item.description"
              @click="replaceDraft(item)"
            >
              <component :is="presetIcons[item.id]" :size="18" aria-hidden="true" />
              {{ item.label }}
            </button>
          </div>
          <p v-if="!pendingReplacement" class="tool-hint" aria-live="polite">
            {{ preset?.description ?? 'Choose a starting point or build your own below.' }}
          </p>
          <div v-else class="tool-stack" role="group" aria-label="Replace draft">
            <p role="status">
              {{ pendingReplacement === 'reset' ? 'Reset this draft?' : `Use “${pendingReplacement.label}” instead?` }}
              This replaces your edits.
            </p>
            <div class="tool-group">
              <button ref="cancelReplacement" type="button" class="tool-btn tool-btn--sm" @click="pendingReplacement = null">Cancel</button>
              <button type="button" class="tool-btn tool-btn--danger tool-btn--sm" @click="replaceDraft(pendingReplacement, true)">Replace draft</button>
            </div>
          </div>
          <ProfileNote v-if="profile.presetId === 'family-friendly'" tone="warning">
            Content warnings aren’t parental controls. Some results may still be unsuitable for children.
          </ProfileNote>
          <div class="field-grid">
            <label class="profile-field">
              <span>Profile name</span>
              <input
                id="configuration-profile-name" ref="nameInput" v-model="profile.name" class="tool-input"
                type="text" maxlength="60" autocomplete="off" placeholder="Living room"
                :aria-invalid="nameInvalid" aria-describedby="profile-name-help"
              >
              <small id="profile-name-help" class="tool-hint" :class="{ 'profile-error': nameInvalid }">
                {{ nameInvalid ? 'Use letters, numbers and simple punctuation. Never paste keys or links.' : 'No account details, keys or links.' }}
              </small>
            </label>
            <ProfileSelect v-model="profile.targetDevice" label="Target device" :options="TARGET_OPTIONS" />
          </div>
        </div>

        <SetupSection :icon="ListOrdered" title="Add-ons" :summary="`${profile.addons.length} in this plan`" open>
          <p class="tool-hint">Keep metadata above stream add-ons. The plan includes catalog IDs, never private links.</p>
          <div class="join-control">
            <select v-model="selectedAddonId" class="tool-input" aria-label="Choose an add-on" :disabled="!availableAddons.length">
              <option value="">{{ availableAddons.length ? 'Choose an add-on…' : 'All add-ons added' }}</option>
              <option v-for="addon in availableAddons" :key="addon.id" :value="addon.id">
                {{ addon.label }} · {{ addon.kind }}
              </option>
            </select>
            <button type="button" class="tool-btn" :disabled="!selectedAddonId" @click="addAddon">
              <Plus aria-hidden="true" /> Add
            </button>
          </div>
          <ol v-if="profile.addons.length" class="ordered-list">
            <li v-for="(addon, index) in profile.addons" :key="addon.id">
              <div class="order-label">
                <span class="ordinal">{{ index + 1 }}</span>
                <span>
                  <strong>{{ addonDetails(addon.id).label }}</strong>
                  <span class="tool-hint">{{ addonDetails(addon.id).description }}</span>
                </span>
              </div>
              <div class="tool-group row-controls">
                <label class="profile-check">
                  <input v-model="addon.enabled" type="checkbox" :aria-label="`Enable ${addonDetails(addon.id).label}`">
                  {{ addon.enabled ? 'On' : 'Off' }}
                </label>
                <OrderButtons
                  :label="addonDetails(addon.id).label" :index="index" :total="profile.addons.length"
                  @move="move(profile.addons, index, $event)" @remove="profile.addons.splice(index, 1)"
                />
              </div>
            </li>
          </ol>
        </SetupSection>

        <SetupSection
          :icon="Cable" title="Source priority"
          :summary="profile.sourcePriority.map(id => optionLabel(SOURCE_OPTIONS, id)).join(' → ')"
        >
          <p class="tool-hint">Put your preferred source first. Keep at least one source.</p>
          <ol class="ordered-list">
            <li v-for="(source, index) in profile.sourcePriority" :key="source">
              <span class="order-label"><span class="ordinal">{{ index + 1 }}</span>{{ optionLabel(SOURCE_OPTIONS, source) }}</span>
              <OrderButtons
                :label="optionLabel(SOURCE_OPTIONS, source)" :index="index" :total="profile.sourcePriority.length" keep-one
                @move="move(profile.sourcePriority, index, $event)" @remove="profile.sourcePriority.splice(index, 1)"
              />
            </li>
          </ol>
          <div v-if="availableSources.length" class="tool-group">
            <button
              v-for="source in availableSources" :key="source.value" type="button"
              class="tool-btn tool-btn--sm" @click="addSource(source.value)"
            ><Plus aria-hidden="true" /> {{ source.label }}</button>
          </div>
        </SetupSection>

        <SetupSection
          :icon="Gauge" title="Quality"
          :summary="sizeInvalid ? 'Check maximum file size' : `${profile.quality.maxResolution} · Up to ${profile.quality.maxSizeGb} GB`"
        >
          <div class="field-grid">
            <ProfileSelect v-model="profile.quality.maxResolution" label="Maximum resolution" :options="RESOLUTION_OPTIONS" />
            <label class="profile-field">
              <span>Maximum file size (GB)</span>
              <input
                v-model.number="profile.quality.maxSizeGb" class="tool-input"
                type="number" min="0.25" max="500" step="0.25" inputmode="decimal"
                :aria-invalid="sizeInvalid" aria-describedby="profile-size-help"
              >
              <small id="profile-size-help" class="tool-hint" :class="{ 'profile-error': sizeInvalid }">0.25 to 500 GB</small>
            </label>
          </div>
          <div class="tool-group quality-options">
            <label class="profile-check"><input v-model="profile.quality.preferHdr" type="checkbox"> Prefer HDR</label>
            <label class="profile-check"><input v-model="profile.quality.allowDolbyVision" type="checkbox"> Allow Dolby Vision</label>
            <label class="profile-check"><input v-model="profile.quality.allowRemux" type="checkbox"> Allow remux</label>
          </div>
          <fieldset>
            <legend>Exclude tags</legend>
            <div class="tag-grid">
              <label v-for="tag in EXCLUDED_TAG_OPTIONS" :key="tag.value" class="profile-check">
                <input v-model="profile.quality.excludedTags" type="checkbox" :value="tag.value"> {{ tag.label }}
              </label>
            </div>
          </fieldset>
        </SetupSection>

        <SetupSection
          :icon="AudioLines" title="Audio and subtitles"
          :summary="`${optionLabel(LANGUAGE_OPTIONS, profile.languages.primaryAudio)} · Subtitles: ${optionLabel(LANGUAGE_OPTIONS, profile.languages.primarySubtitle)}`"
        >
          <div class="field-grid">
            <ProfileSelect v-model="profile.languages.primaryAudio" label="Primary audio" :options="LANGUAGE_OPTIONS.filter(item => item.value !== 'none')" />
            <ProfileSelect v-model="profile.languages.secondaryAudio" label="Secondary audio" :options="LANGUAGE_OPTIONS" />
            <ProfileSelect v-model="profile.languages.primarySubtitle" label="Primary subtitles" :options="LANGUAGE_OPTIONS" />
            <ProfileSelect v-model="profile.languages.secondarySubtitle" label="Secondary subtitles" :options="LANGUAGE_OPTIONS" />
            <ProfileSelect v-model="profile.languages.subtitleVisibility" label="Subtitle visibility" :options="SUBTITLE_VISIBILITY_OPTIONS" />
          </div>
          <div>
            <label class="profile-check"><input v-model="profile.languages.preferForced" type="checkbox"> Prefer forced subtitles for foreign dialogue</label>
            <label class="profile-check"><input v-model="profile.languages.onlyPreferred" type="checkbox"> Show only preferred languages</label>
          </div>
        </SetupSection>

        <SetupSection :icon="PlayCircle" title="Player" :summary="`${optionLabel(PLAYER_ENGINE_OPTIONS, profile.player.engine)} · ${optionLabel(BUFFER_OPTIONS, profile.player.bufferProfile)} buffer`">
          <div class="field-grid">
            <ProfileSelect v-model="profile.player.engine" label="Player engine" :options="PLAYER_ENGINE_OPTIONS" />
            <ProfileSelect v-model="profile.player.selectionMode" label="Stream selection" :options="SELECTION_MODE_OPTIONS" />
            <ProfileSelect v-model="profile.player.bufferProfile" label="Buffer profile" :options="BUFFER_OPTIONS" />
            <ProfileSelect v-model="profile.player.hardwareDecoding" label="Hardware decoding" :options="HARDWARE_DECODING_OPTIONS" />
            <ProfileSelect v-model="profile.player.addonSubtitleStartup" label="Add-on subtitle startup" :options="ADDON_SUBTITLE_STARTUP_OPTIONS" />
          </div>
          <div>
            <label v-for="option in playerOptions" :key="option.key" class="profile-check">
              <input v-model="profile.player[option.key]" type="checkbox"> {{ option.label }}
            </label>
          </div>
        </SetupSection>

        <SetupSection :icon="PanelsTopLeft" title="Interface" :summary="`${optionLabel(THEME_OPTIONS, profile.interface.theme)} · ${optionLabel(HOME_LAYOUT_OPTIONS, profile.interface.homeLayout)} layout`">
          <div class="field-grid">
            <ProfileSelect v-model="profile.interface.theme" label="Theme" :options="THEME_OPTIONS" />
            <ProfileSelect v-model="profile.interface.homeLayout" label="Home layout" :options="HOME_LAYOUT_OPTIONS" />
          </div>
          <div>
            <label v-for="option in interfaceOptions" :key="option.key" class="profile-check">
              <input v-model="profile.interface[option.key]" type="checkbox"> {{ option.label }}
            </label>
          </div>
        </SetupSection>

        <SetupSection
          :icon="KeyRound" title="Credential reminders"
          :summary="profile.credentials.length ? `${profile.credentials.length} selected` : 'None selected'"
        >
          <p class="tool-hint">Choose services the recipient needs to connect. Only the reminders are shared, never the values.</p>
          <div class="field-grid">
            <label v-for="credential in CREDENTIAL_CATALOG" :key="credential.serviceId" class="profile-check">
              <input v-model="profile.credentials" type="checkbox" :value="credential.serviceId">
              <span>
                <strong>{{ credential.label }}</strong>
                <span v-for="field in credential.fields" :key="field.id" class="tool-hint">{{ field.placeholder }}</span>
              </span>
            </label>
          </div>
        </SetupSection>
      </fieldset>

      <section class="tool-panel tool-stack share-panel" aria-label="Share this setup">
        <h2>Share this setup</h2>
        <dl v-if="!created" class="profile-facts">
          <div><dt>Device</dt><dd>{{ optionLabel(TARGET_OPTIONS, profile.targetDevice) }}</dd></div>
          <div><dt>Add-ons</dt><dd>{{ profile.addons.filter(item => item.enabled).length }} of {{ profile.addons.length }} enabled</dd></div>
          <div><dt>Resolution</dt><dd>{{ profile.quality.maxResolution }}</dd></div>
          <div><dt>Reminders</dt><dd>{{ profile.credentials.length }}</dd></div>
        </dl>
        <ProfileNote tone="privacy" title="No credentials">
          Anyone with the code can see this plan. Keep passwords, tokens and private links out of it.
        </ProfileNote>
        <p v-if="shareRequirement" class="tool-hint">{{ shareRequirement }}</p>
        <ProfileNote v-if="shareError" tone="error">{{ shareError }}</ProfileNote>
        <template v-if="created">
          <p role="status" class="tool-hint">Code ready. Later edits won’t change this link.</p>
          <SetupShareLink :key="created.code" :code="created.code" :expires-at="created.expiresAt" :name="profile.name" />
        </template>
        <button
          v-else type="button" class="tool-btn tool-btn--primary"
          :disabled="!!shareRequirement || shareBusy" :aria-busy="shareBusy" @click="createShareCode"
        ><Link2 aria-hidden="true" /> {{ shareBusy ? 'Creating code…' : 'Create share code' }}</button>
        <button type="button" class="tool-btn" :disabled="!validation.valid" @click="downloadProfile(profile)">
          <Download aria-hidden="true" /> Download JSON
        </button>
        <button v-if="created" type="button" class="tool-btn tool-btn--quiet tool-btn--sm" :disabled="shareBusy" @click="createShareCode">
          {{ shareBusy ? 'Creating code…' : 'Create another code' }}
        </button>
        <p class="tool-hint">This plan is a setup guide, not a Nuvio backup.</p>
      </section>
    </div>

    <template v-else>
      <form class="tool-panel tool-stack code-form" @submit.prevent="loadSharedProfile">
        <label for="profile-code">Six-character share code</label>
        <div class="join-control">
          <input
            id="profile-code" ref="codeInput" v-model="enteredCode" class="tool-input"
            type="text" placeholder="ABC234" maxlength="6" autocomplete="off" autocapitalize="characters"
            spellcheck="false" :disabled="loadBusy" :aria-invalid="!!loadError"
            :aria-describedby="loadError ? 'profile-code-error' : undefined" @input="clearLookup"
          >
          <button type="submit" class="tool-btn tool-btn--primary" :disabled="loadBusy || !enteredCode.trim()">
            {{ loadBusy ? 'Opening…' : 'Open' }} <ArrowRight aria-hidden="true" />
          </button>
        </div>
        <p v-if="loadBusy" role="status" class="tool-hint">Loading {{ enteredCode }}…</p>
        <ProfileNote v-if="loadError" id="profile-code-error" tone="error" title="Couldn’t open this setup">{{ loadError }}</ProfileNote>
      </form>
      <div v-if="opened" class="profile-workspace">
        <section class="tool-panel editor" aria-label="Shared setup">
          <div class="tool-stack basics">
            <h2>{{ opened.profile.name }}</h2>
            <ProfileNote tone="privacy">
              This plan contains no keys, tokens, passwords or private add-on links. Enter your own details only in each service.
            </ProfileNote>
            <ProfileNote v-if="opened.profile.presetId === 'family-friendly'" tone="warning">
              Content warnings aren’t parental controls. Some results may still be unsuitable for children.
            </ProfileNote>
          </div>
          <SetupSection :icon="ListOrdered" title="Add-ons" :summary="`${opened.profile.addons.length} in this plan`" open>
            <ol v-if="opened.profile.addons.length" class="ordered-list">
              <li v-for="(addon, index) in opened.profile.addons" :key="addon.id">
                <div class="order-label">
                  <span class="ordinal">{{ index + 1 }}</span>
                  <span>
                    <strong>{{ addonDetails(addon.id).label }}</strong>
                    <span class="tool-hint">{{ addon.enabled ? addonDetails(addon.id).description : 'Disabled in this setup' }}</span>
                  </span>
                </div>
                <a
                  class="tool-btn tool-btn--sm" :href="addonDetails(addon.id).configureUrl" target="_blank" rel="noopener noreferrer"
                  :aria-label="`Configure ${addonDetails(addon.id).label} (opens in new tab)`"
                >Configure <ExternalLink aria-hidden="true" /></a>
              </li>
            </ol>
            <p v-else class="tool-hint">No add-ons selected.</p>
          </SetupSection>
          <SetupSection v-for="item in summary" :key="item.title" :title="item.title" :icon="item.icon" :summary="item.lines[0]">
            <ul class="summary-list"><li v-for="line in item.lines" :key="line">{{ line }}</li></ul>
          </SetupSection>
          <SetupSection :icon="KeyRound" title="Credential checklist" :summary="`${checkedCredentials.length} of ${receivedCredentials.length} complete`" open>
            <template v-if="receivedCredentials.length">
              <span class="tool-hint">{{ checkedCredentials.length }} of {{ receivedCredentials.length }} complete. Checks only track progress on this page.</span>
              <div>
                <label v-for="service in receivedCredentials" :key="service.serviceId" class="profile-check">
                  <input v-model="checkedCredentials" type="checkbox" :value="service.serviceId">
                  <span>
                    <strong>{{ service.label }}</strong>
                    <span v-for="field in service.fields" :key="field.id" class="tool-hint">{{ field.placeholder }}</span>
                  </span>
                </label>
              </div>
            </template>
            <p v-else class="tool-hint">No credential reminders.</p>
          </SetupSection>
        </section>

        <section class="tool-panel tool-stack share-panel" aria-label="Use this plan">
          <h2>Use this plan</h2>
          <p class="tool-hint">Profile Transfer shows a checklist. Opening a plan won’t change your Nuvio account.</p>
          <button type="button" class="tool-btn tool-btn--primary" @click="openInProfileTransfer">
            Open in Profile Transfer <ArrowRight aria-hidden="true" />
          </button>
          <ProfileNote v-if="transferError" tone="error">{{ transferError }}</ProfileNote>
          <button type="button" class="tool-btn" @click="customizeCopy">
            <SlidersHorizontal aria-hidden="true" /> Customize a copy
          </button>
          <button type="button" class="tool-btn" @click="downloadProfile(opened.profile)">
            <Download aria-hidden="true" /> Download JSON
          </button>
          <SetupShareLink :key="opened.code" :code="opened.code" :expires-at="opened.expiresAt" :name="opened.profile.name" />
        </section>
      </div>
    </template>
  </div>
</template>

<style scoped>
.editor {
  min-inline-size: 0;
  padding-block: 0;
  container: editor / inline-size;
}
.basics {
  padding-block: 20px;
  border-bottom: 1px solid var(--color-fd-border);
}
.presets {
  display: grid;
  gap: 8px;
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
.presets button {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-direction: column;
  gap: 6px;
  padding: 12px 4px;
  border: 1px solid var(--color-fd-border);
  border-radius: 8px;
  color: var(--color-fd-foreground);
  font-size: 13px;
  font-weight: 500;
  line-height: 1.4;
}
.presets button svg { color: var(--color-fd-muted-foreground); }
.presets button:enabled:hover,
.presets button[aria-pressed="true"] {
  background: var(--color-fd-accent);
  color: var(--color-fd-primary);
}
.presets button[aria-pressed="true"] {
  border-color: var(--color-fd-primary);
}
.presets button:enabled:hover svg, .presets button[aria-pressed="true"] svg { color: inherit; }
.field-grid, .tag-grid {
  display: grid;
  gap: 12px 16px;
  grid-template-columns: minmax(0, 1fr);
}
.quality-options { gap: 4px 16px; }
legend { font-weight: 500; margin-bottom: 8px; }
.tag-grid {
  grid-template-columns: repeat(auto-fit, minmax(min(126px, 100%), 1fr));
  row-gap: 0;
}
.join-control {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 8px;
}
.ordered-list {
  list-style: none;
  padding: 0;
  margin: 0;
}
.ordered-list li {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px 12px;
  padding-block: 10px;
}
.ordered-list li + li { border-top: 1px solid var(--color-fd-border); }
.order-label { display: flex; align-items: flex-start; gap: 10px; }
.order-label:has(strong) { flex: 1 1 200px; }
.order-label .tool-hint { display: block; margin-top: 2px; }
.ordinal {
  flex: none;
  color: var(--color-fd-muted-foreground);
  font-size: 13px;
  font-variant-numeric: tabular-nums;
}
.row-controls { flex: none; }
.row-controls label { width: 56px; }
.code-form { max-width: 520px; gap: 10px; }
.code-form label { font-weight: 500; }
.code-form input {
  text-transform: uppercase;
  letter-spacing: .12em;
  font-family: var(--vp-font-family-mono, monospace);
}
.summary-list { padding: 0; margin: 0; list-style: none; }
.summary-list li + li { margin-top: 6px; }
@container editor (min-width: 390px) {
  .field-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@container editor (min-width: 300px) and (max-width: 469px) {
  .presets button { flex-direction: row; justify-content: flex-start; text-align: start; padding: 10px 8px; }
  .presets button svg { flex: none; }
}
@container editor (min-width: 470px) {
  .presets { grid-template-columns: repeat(4, minmax(0, 1fr)); }
}
@container editor (max-width: 389px) {
  .row-controls { width: 100%; justify-content: space-between; }
}
@container profile-tool (min-width: 700px) {
  .share-panel { position: sticky; top: calc(var(--fd-nav-height, 64px) + 32px); }
}
@container profile-tool (max-width: 380px) {
  .profile-toolbar > .tool-group { width: 100%; justify-content: space-between; }
}
</style>
