<script setup lang="ts">
import { ref, reactive, computed, nextTick, onBeforeUnmount, onDeactivated, watch } from 'vue'
import { useData, withBase } from 'vitepress'
import {
  ArrowLeft, ArrowRight, Check, ChevronDown, Circle, CircleAlert, CircleCheck,
  CloudLightning, ExternalLink, Eye, EyeOff, Globe, LoaderCircle, LockKeyhole,
  RotateCcw, ShieldCheck, Zap
} from '@lucide/vue'
import SetupValue from './SetupValue.vue'

const { lang } = useData()

const props = withDefaults(defineProps<{
  defaultExpanded?: boolean
  hideTip?: boolean
  hideHeader?: boolean
}>(), {
  defaultExpanded: true,
  hideTip: false,
  hideHeader: false
})

const translations = {
  en: {
    profilesLabel: 'Profiles',
    accountLabel: 'Account',
    verifyLabel: 'Verification',
    reviewLabel: 'Review',
    stepsLabel: 'Setup progress',
    matchingLabel: 'Keys and password',
    sharedNote: 'This selection affects Main and every profile that shares its add-ons.',
    security: 'Your details go through the wiki to Nuvio to look up your profiles.',
    show: 'Show',
    hide: 'Hide',
    question: 'Choose a streaming source',
    yesDesc: 'Use your TorBox subscription for faster, more consistent playback through AIOStreams.',
    noDesc: 'Stream over HTTPS after a short verification. Availability depends on the source.',
    recommended: 'Recommended',
    paidLabel: 'Paid',
    freeLabel: 'Free',
    guidedSetup: 'Quick setup',
    paidTitle: 'TorBox and AIOStreams',
    freeTitle: 'PenguPlay',
    stepOf: 'Step {current} of {total}',
    back: 'Back',
    continue: 'Continue',
    accountPageTitle: 'Sign in to Nuvio',
    accountPageDesc: 'Use your Nuvio sign-in details. If you’re new, we’ll create your account when you install.',
    profilesPageTitle: 'Choose Nuvio profiles',
    profilesPageDesc: 'Select the profiles that should use this add-on.',
    profilesFallback: 'These details didn’t match an account. New accounts start with the Main profile. Already have an account? Go back and check your password.',
    profileSharesPrimary: 'Shares add-ons with Main',
    profilesRequiredError: 'Choose at least one Nuvio profile.',
    profilesLoading: 'Loading profiles…',
    torboxPageTitle: 'Connect TorBox',
    torboxPageDesc: 'Copy your API key from TorBox settings.',
    modePageTitle: 'Configure AIOStreams',
    modePageDesc: 'Keep the default catalog or choose your own.',
    catalogPageTitle: 'Choose a catalog',
    catalogPageDesc: 'This controls where the home-screen rows and titles come from.',
    matchingPageTitle: 'Matching and password',
    matchingPageDesc: 'TMDB and TVDB keys are optional.',
    penguPageTitle: 'Verify with Cloudflare',
    penguPageDesc: 'Complete this check to create a personal PenguPlay add-on.',
    reviewTitle: 'Review your setup',
    reviewDesc: 'Check the profiles and settings before you install.',
    reviewAccount: 'Nuvio account',
    reviewProfiles: 'Install on',
    reviewStreaming: 'Streaming add-on',
    reviewCatalog: 'Catalog',
    reviewMatching: 'Matching keys',
    reviewNotAdded: 'Not added',
    edit: 'Edit',
    emailLabel: 'Email address',
    emailPlaceholder: 'you@example.com',
    emailReqError: 'Enter your email address.',
    emailInvalidError: 'Enter a valid email address, such as name@example.com.',
    passwordLabel: 'Nuvio password',
    passwordPlaceholder: 'At least 6 characters',
    passwordMinError: 'Your Nuvio password must be at least 6 characters.',
    torboxRefDesc: 'Get TorBox with my referral link',
    torboxKeyLabel: 'TorBox API key',
    torboxKeyPlaceholder: 'Paste your TorBox API key',
    torboxHelpLink: 'TorBox settings',
    torboxReqError: 'Enter your TorBox API key.',
    aiostreamsPwdLabel: 'AIOStreams config password',
    aiostreamsPwdHelp: 'Keep this if you want to edit AIOStreams later.',
    aiostreamsPwdMinError: 'The AIOStreams config password must be at least 6 characters.',
    regenerate: 'Regenerate',
    modeLabel: 'Setup mode',
    simpleMode: 'Simple',
    simpleModeDesc: 'Keep compatible metadata or add Nuvio Catalog.',
    advancedMode: 'Advanced',
    advancedModeDesc: 'Choose a catalog and add optional matching keys.',
    catalogLabel: 'Catalog add-on',
    catalogHelp: 'Nuvio Catalog is the default in both setup modes.',
    catalogNuvio: 'Nuvio Catalog (recommended)',
    catalogAutomatic: 'Keep existing metadata, otherwise Nuvio Catalog',
    catalogCinemeta: 'Cinemeta',
    catalogNone: 'No catalog add-on',
    catalogCustom: 'Custom manifest URL',
    customCatalogLabel: 'Catalog manifest URL',
    customCatalogPlaceholder: 'https://example.com/manifest.json',
    customCatalogError: 'Enter a valid HTTPS catalog or manifest URL.',
    advancedDesc: 'A TMDB key also enables title, year and release checks.',
    tmdbLabel: 'TMDB API key',
    tvdbLabel: 'TVDB API key',
    optional: 'Optional',
    penguChecking: 'Loading the check…',
    penguVerifying: 'Creating PenguPlay…',
    penguConnected: 'Check complete',
    penguConnectedDesc: 'PenguPlay is ready to install. You can continue.',
    penguLoadError: 'The human check could not load. Refresh the page and try again.',
    penguExpired: 'The check expired. Please complete it again.',
    penguManifestError: 'Complete the human check before continuing.',
    submitPaid: 'Install AIOStreams',
    submitFree: 'Install PenguPlay',
    privacyPaid: 'The wiki sends your sign-in details to Nuvio and uses TorBox and Midnight’s AIOStreams instance to configure the add-on.',
    privacyFree: 'Cloudflare checks your verification. The wiki uses your Nuvio account to install the private PenguPlay add-on.',
    buildingTitle: 'Setting things up',
    validating: 'Validate details',
    checkTorbox: 'Check TorBox',
    checkPenguplay: 'Check PenguPlay',
    connectNuvio: 'Connect Nuvio',
    buildAiostreams: 'Build AIOStreams',
    installAddons: 'Install add-ons',
    readyTitle: 'Your Nuvio setup is ready',
    aioManifestLabel: 'AIOStreams manifest',
    openAioSettings: 'Open AIOStreams settings',
    startOver: 'Start over',
    dismiss: 'Dismiss',
    checkFieldBtn: 'Check field',
    setupStopped: 'Setup stopped',
    yourCredentials: 'Your credentials',
    credentialsNote: 'Save these details before you leave. Keep passwords and links private.',
    nuvioPasswordLabel: 'Nuvio password',
    aiostreamsPasswordLabel: 'AIOStreams settings password',
    showNuvioPassword: 'Show Nuvio password',
    hideNuvioPassword: 'Hide Nuvio password',
    showTorboxApiKey: 'Show TorBox API key',
    hideTorboxApiKey: 'Hide TorBox API key'
  },
  nl: {
    profilesLabel: 'Profielen',
    accountLabel: 'Account',
    verifyLabel: 'Verificatie',
    reviewLabel: 'Controleren',
    stepsLabel: 'Voortgang',
    matchingLabel: 'Sleutels en wachtwoord',
    sharedNote: 'Je wijzigt hiermee het hoofdprofiel en alle profielen die de addons ervan gebruiken.',
    security: 'Je gegevens gaan via de wiki naar Nuvio om je profielen op te halen.',
    show: 'Toon',
    hide: 'Verberg',
    question: 'Kies een streamingbron',
    yesDesc: 'Gebruik je TorBox-abonnement voor sneller en stabieler afspelen via AIOStreams.',
    noDesc: 'Stream via HTTPS na een korte controle. Het aanbod verschilt per bron.',
    recommended: 'Aanbevolen',
    paidLabel: 'Betaald',
    freeLabel: 'Gratis',
    guidedSetup: 'Snelle installatie',
    paidTitle: 'TorBox en AIOStreams',
    freeTitle: 'PenguPlay',
    stepOf: 'Stap {current} van {total}',
    back: 'Terug',
    continue: 'Verder',
    accountPageTitle: 'Meld je aan bij Nuvio',
    accountPageDesc: 'Gebruik je inloggegevens van Nuvio. Ben je nieuw? Dan maken we je account bij de installatie aan.',
    profilesPageTitle: 'Kies Nuvio-profielen',
    profilesPageDesc: 'Kies de profielen die deze addon moeten gebruiken.',
    profilesFallback: 'Deze gegevens komen niet overeen met een account. Nieuwe accounts beginnen met het hoofdprofiel. Heb je al een account? Ga terug en controleer je wachtwoord.',
    profileSharesPrimary: 'Deelt addons met het hoofdprofiel',
    profilesRequiredError: 'Kies minimaal één Nuvio-profiel.',
    profilesLoading: 'Profielen laden…',
    torboxPageTitle: 'Koppel TorBox',
    torboxPageDesc: 'Kopieer je API-sleutel uit de TorBox-instellingen.',
    modePageTitle: 'AIOStreams instellen',
    modePageDesc: 'Gebruik de standaardcatalogus of kies er zelf een.',
    catalogPageTitle: 'Kies een catalogus',
    catalogPageDesc: 'Hiermee bepaal je waar de rijen en titels op het startscherm vandaan komen.',
    matchingPageTitle: 'Koppelsleutels en wachtwoord',
    matchingPageDesc: 'Sleutels voor TMDB en TVDB zijn optioneel.',
    penguPageTitle: 'Verificatie via Cloudflare',
    penguPageDesc: 'Voltooi deze controle om je eigen PenguPlay-addon te maken.',
    reviewTitle: 'Controleer je instellingen',
    reviewDesc: 'Controleer je profielen en instellingen voor de installatie.',
    reviewAccount: 'Nuvio-account',
    reviewProfiles: 'Installeren op',
    reviewStreaming: 'Streaming-addon',
    reviewCatalog: 'Catalogus',
    reviewMatching: 'Koppelsleutels',
    reviewNotAdded: 'Niet toegevoegd',
    edit: 'Wijzig',
    emailLabel: 'E-mailadres',
    emailPlaceholder: 'je@voorbeeld.com',
    emailReqError: 'Voer je e-mailadres in.',
    emailInvalidError: 'Voer een geldig e-mailadres in, zoals naam@voorbeeld.com.',
    passwordLabel: 'Nuvio-wachtwoord',
    passwordPlaceholder: 'Minimaal 6 tekens',
    passwordMinError: 'Je Nuvio-wachtwoord moet minimaal 6 tekens lang zijn.',
    torboxRefDesc: 'Neem TorBox via mijn verwijzingslink',
    torboxKeyLabel: 'TorBox API-sleutel',
    torboxKeyPlaceholder: 'Plak je TorBox API-sleutel',
    torboxHelpLink: 'TorBox-instellingen',
    torboxReqError: 'Voer je TorBox API-sleutel in.',
    aiostreamsPwdLabel: 'AIOStreams-configuratiewachtwoord',
    aiostreamsPwdHelp: 'Bewaar dit als je AIOStreams later wilt bewerken.',
    aiostreamsPwdMinError: 'Het AIOStreams-configuratiewachtwoord moet minimaal 6 tekens lang zijn.',
    regenerate: 'Genereer nieuwe',
    modeLabel: 'Installatiemodus',
    simpleMode: 'Eenvoudig',
    simpleModeDesc: 'Behoud geschikte metadata of voeg Nuvio Catalog toe.',
    advancedMode: 'Geavanceerd',
    advancedModeDesc: 'Kies een catalogus en voeg eventueel koppelsleutels toe.',
    catalogLabel: 'Catalogus-addon',
    catalogHelp: 'Nuvio Catalog is de standaard in beide installatiemodi.',
    catalogNuvio: 'Nuvio Catalog (aanbevolen)',
    catalogAutomatic: 'Bestaande metadata behouden, anders Nuvio Catalog',
    catalogCinemeta: 'Cinemeta',
    catalogNone: 'Geen catalogus-addon',
    catalogCustom: 'Aangepaste manifest-URL',
    customCatalogLabel: 'Catalogus-manifest-URL',
    customCatalogPlaceholder: 'https://voorbeeld.nl/manifest.json',
    customCatalogError: 'Voer een geldige HTTPS-catalogus- of manifest-URL in.',
    advancedDesc: 'Met een TMDB-sleutel controleert AIOStreams ook de titel, het jaar en de releasedatum.',
    tmdbLabel: 'TMDB API-sleutel',
    tvdbLabel: 'TVDB API-sleutel',
    optional: 'Optioneel',
    penguChecking: 'Controle laden…',
    penguVerifying: 'PenguPlay maken…',
    penguConnected: 'Controle voltooid',
    penguConnectedDesc: 'PenguPlay is klaar om te installeren. Je kunt verder.',
    penguLoadError: 'De menselijke controle kon niet worden geladen. Vernieuw de pagina en probeer het opnieuw.',
    penguExpired: 'De controle is verlopen. Voltooi hem opnieuw.',
    penguManifestError: 'Voltooi de menselijke controle voordat je verdergaat.',
    submitPaid: 'Installeer AIOStreams',
    submitFree: 'Installeer PenguPlay',
    privacyPaid: 'De wiki stuurt je inloggegevens naar Nuvio en gebruikt TorBox en de AIOStreams-instantie van Midnight om de addon in te stellen.',
    privacyFree: 'Cloudflare voert de controle uit. De wiki gebruikt je Nuvio-account om de privé-addon van PenguPlay te installeren.',
    buildingTitle: 'Bezig met instellen',
    validating: 'Gegevens valideren',
    checkTorbox: 'TorBox controleren',
    checkPenguplay: 'PenguPlay controleren',
    connectNuvio: 'Nuvio verbinden',
    buildAiostreams: 'AIOStreams bouwen',
    installAddons: 'Addons installeren',
    readyTitle: 'Je Nuvio-setup is gereed',
    aioManifestLabel: 'AIOStreams-manifest',
    openAioSettings: 'Open AIOStreams-instellingen',
    startOver: 'Opnieuw beginnen',
    dismiss: 'Sluiten',
    checkFieldBtn: 'Controleer veld',
    setupStopped: 'Setup gestopt',
    yourCredentials: 'Jouw inloggegevens',
    credentialsNote: 'Bewaar deze gegevens voordat je vertrekt. Houd wachtwoorden en links privé.',
    nuvioPasswordLabel: 'Nuvio-wachtwoord',
    aiostreamsPasswordLabel: 'AIOStreams-instellingenwachtwoord',
    showNuvioPassword: 'Nuvio-wachtwoord tonen',
    hideNuvioPassword: 'Nuvio-wachtwoord verbergen',
    showTorboxApiKey: 'TorBox API-sleutel tonen',
    hideTorboxApiKey: 'TorBox API-sleutel verbergen'
  }
}

const t = computed(() => translations[(lang.value || '').startsWith('nl') ? 'nl' : 'en'])

type ViewMode = 'choice' | 'form' | 'progress' | 'result'
type SetupPath = 'debrid' | 'https'
type SetupMode = 'simple' | 'advanced'
type CatalogMode = 'nuvio' | 'cinemeta' | 'none' | 'custom'
type WizardPage =
  | 'account'
  | 'profiles'
  | 'torbox'
  | 'mode'
  | 'catalog'
  | 'matching'
  | 'penguplay'
  | 'review'

const currentView = ref<ViewMode>('choice')
const setupPath = ref<SetupPath | null>(null)
const isCollapsed = ref(!props.defaultExpanded)
const setupMode = ref<SetupMode>('simple')
const formPage = ref(0)

const form = reactive({
  email: '',
  nuvioPassword: '',
  torboxApiKey: '',
  aiostreamsPassword: '',
  penguplayReceipt: '',
  tmdbApiKey: '',
  tvdbApiKey: '',
  catalogMode: 'nuvio' as CatalogMode,
  customCatalogUrl: '',
  profileIds: [] as number[]
})

const errors = reactive({
  email: '',
  nuvioPassword: '',
  torboxApiKey: '',
  aiostreamsPassword: '',
  penguplayAuth: '',
  penguplayCreate: '',
  customCatalogUrl: '',
  profiles: ''
})

interface NuvioProfileOption {
  profileIndex: number
  name: string
  usesPrimaryAddons: boolean
}

const profileOptions = ref<NuvioProfileOption[]>([])
const profilesLoading = ref(false)
const profileLookupFallback = ref(false)
const profilesLoaded = ref(false)

const showNuvioPassword = ref(false)
const showTorboxApiKey = ref(false)
const showAioPassword = ref(false)
const root = ref<HTMLElement>()
const heading = ref<HTMLElement>()
const turnstileContainer = ref<HTMLElement | null>(null)
const turnstileReady = ref(false)
const turnstileLoading = ref(false)
const penguplayCreateBusy = ref(false)
const progressMessage = ref('Starting...')
const activeStep = ref('details')
const completedSteps = ref<string[]>([])

const stepsOrder = computed(() => setupPath.value === 'https'
  ? ['details', 'penguplay', 'nuvio', 'addons']
  : ['details', 'torbox', 'nuvio', 'aiostreams', 'addons'])

const progressSteps = computed(() => setupPath.value === 'https'
  ? [
      { id: 'details', label: t.value.validating },
      { id: 'penguplay', label: t.value.checkPenguplay },
      { id: 'nuvio', label: t.value.connectNuvio },
      { id: 'addons', label: t.value.installAddons }
    ]
  : [
      { id: 'details', label: t.value.validating },
      { id: 'torbox', label: t.value.checkTorbox },
      { id: 'nuvio', label: t.value.connectNuvio },
      { id: 'aiostreams', label: t.value.buildAiostreams },
      { id: 'addons', label: t.value.installAddons }
    ])

const wizardPages = computed<WizardPage[]>(() => {
  if (setupPath.value === 'https') {
    return ['account', 'profiles', 'penguplay', 'review']
  }

  return setupMode.value === 'advanced'
    ? ['account', 'profiles', 'torbox', 'mode', 'catalog', 'matching', 'review']
    : ['account', 'profiles', 'torbox', 'mode', 'review']
})

const currentPage = computed<WizardPage>(() =>
  wizardPages.value[Math.min(formPage.value, wizardPages.value.length - 1)] || 'account'
)

const wizardStepLabel = computed(() => t.value.stepOf
  .replace('{current}', String(formPage.value + 1))
  .replace('{total}', String(wizardPages.value.length)))

const stepLabels = computed(() => ({
  account: t.value.accountLabel,
  profiles: t.value.profilesLabel,
  torbox: 'TorBox',
  mode: t.value.modeLabel,
  catalog: t.value.reviewCatalog,
  matching: t.value.matchingLabel,
  penguplay: t.value.verifyLabel,
  review: t.value.reviewLabel
}))

const busy = computed(() => profilesLoading.value || penguplayCreateBusy.value || isSubmitting.value)
// The API maps a shared profile to Main, and changes to Main also affect all linked profiles.
const sharedProfileSelected = computed(() => profileOptions.value.some(profile =>
  profile.usesPrimaryAddons && (form.profileIds.includes(1) || form.profileIds.includes(profile.profileIndex))
))

const pageTitle = computed(() => ({
  account: t.value.accountPageTitle,
  profiles: t.value.profilesPageTitle,
  torbox: t.value.torboxPageTitle,
  mode: t.value.modePageTitle,
  catalog: t.value.catalogPageTitle,
  matching: t.value.matchingPageTitle,
  penguplay: t.value.penguPageTitle,
  review: t.value.reviewTitle
})[currentPage.value])

const pageDescription = computed(() => ({
  account: t.value.accountPageDesc,
  profiles: t.value.profilesPageDesc,
  torbox: t.value.torboxPageDesc,
  mode: t.value.modePageDesc,
  catalog: t.value.catalogPageDesc,
  matching: t.value.matchingPageDesc,
  penguplay: t.value.penguPageDesc,
  review: t.value.reviewDesc
})[currentPage.value])

const catalogName = computed(() => ({
  nuvio: t.value.catalogNuvio,
  cinemeta: t.value.catalogCinemeta,
  none: t.value.catalogNone,
  custom: t.value.catalogCustom
})[form.catalogMode])

const matchingSummary = computed(() => {
  const names = [
    ...(form.tmdbApiKey.trim() ? ['TMDB'] : []),
    ...(form.tvdbApiKey.trim() ? ['TVDB'] : [])
  ]
  return names.length ? names.join(' + ') : t.value.reviewNotAdded
})

const profileSummary = computed(() => profileOptions.value
  .filter(profile => form.profileIds.includes(profile.profileIndex))
  .map(profile => profile.name)
  .join(' + '))

interface SetupResult {
  setupPath: SetupPath
  email: string
  nuvioAccountCreated: boolean
  nuvioPassword?: string
  aiostreamsPassword?: string
  installedProfiles: number
  aiostreamsManifest?: string
  aiostreamsConfigureUrl?: string
  addons: string[]
}

const result = ref<SetupResult | null>(null)
const globalError = ref<string | null>(null)
const lastErrorField = ref<string | null>(null)
const isSubmitting = ref(false)

const resultConfigureUrl = computed(() => result.value?.setupPath === 'https'
  ? ''
  : result.value?.aiostreamsConfigureUrl || '')

const penguplayConnected = computed(() => form.penguplayReceipt.length >= 32)
const penguplayCheckComplete = computed(() => penguplayConnected.value || turnstileReady.value)
let turnstileWidgetId: string | null = null

interface TurnstileApi {
  render: (container: HTMLElement, options: Record<string, unknown>) => string
  getResponse: (widgetId: string) => string | undefined
  isExpired: (widgetId: string) => boolean
  reset: (widgetId?: string) => void
  remove: (widgetId: string) => void
}

declare global {
  interface Window {
    turnstile?: TurnstileApi
  }
}

function randomPassword() {
  const bytes = crypto.getRandomValues(new Uint8Array(18))
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%'
  return Array.from(bytes).map((val) => alphabet[val % alphabet.length]).join('')
}

function generatePassword() {
  form.aiostreamsPassword = randomPassword()
  errors.aiostreamsPassword = ''
}

type ReviewItem = { label: string; value: string; page?: WizardPage }

const reviewItems = computed(() => {
  const debrid = setupPath.value === 'debrid'
  const custom = debrid && setupMode.value === 'advanced'
  const items: ReviewItem[] = [
    { label: t.value.reviewAccount, value: form.email, page: 'account' },
    { label: t.value.reviewProfiles, value: profileSummary.value, page: 'profiles' },
    { label: t.value.reviewStreaming, value: debrid ? t.value.paidTitle : t.value.freeTitle, page: debrid ? 'torbox' : 'penguplay' },
    { label: t.value.reviewCatalog, value: custom ? catalogName.value : t.value.catalogAutomatic, page: custom ? 'catalog' : undefined }
  ]
  if (debrid) items.push({ label: t.value.modeLabel, value: custom ? t.value.advancedMode : t.value.simpleMode, page: 'mode' })
  if (custom) items.push({ label: t.value.reviewMatching, value: matchingSummary.value, page: 'matching' })
  return items
})

function selectPath(path: SetupPath) {
  if (path === 'debrid') resetPenguplayConnection()
  setupPath.value = path
  formPage.value = 0
  clearErrors()
  globalError.value = null
  currentView.value = 'form'
}

function changePath() {
  formPage.value = 0
  globalError.value = null
  lastErrorField.value = null
  currentView.value = 'choice'
}

function setSetupMode(mode: SetupMode) {
  setupMode.value = mode
  errors.customCatalogUrl = ''
}

function resetProfileSelection() {
  profileOptions.value = []
  form.profileIds = []
  profileLookupFallback.value = false
  profilesLoaded.value = false
  errors.profiles = ''
}

function handleAccountInput(field: 'email' | 'nuvioPassword') {
  errors[field] = ''
  resetProfileSelection()
}

async function loadProfileOptions(): Promise<boolean> {
  if (profilesLoaded.value && profileOptions.value.length) return true

  profilesLoading.value = true
  errors.profiles = ''
  try {
    const response = await fetch(withBase('/api/ai/profiles'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: form.email, password: form.nuvioPassword })
    })
    const data = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(data?.error || 'Nuvio profiles could not be loaded.')

    const profiles = Array.isArray(data?.profiles)
      ? data.profiles.filter((profile: any) => (
          Number.isInteger(Number(profile?.profileIndex)) &&
          Number(profile.profileIndex) > 0
        )).map((profile: any) => ({
          profileIndex: Number(profile.profileIndex),
          name: String(profile.name || `Profile ${profile.profileIndex}`),
          usesPrimaryAddons: profile.usesPrimaryAddons === true
        }))
      : []
    if (!profiles.length) throw new Error('Nuvio returned no usable profiles.')

    profileOptions.value = profiles
    form.profileIds = profiles.map((profile: NuvioProfileOption) => profile.profileIndex)
    profileLookupFallback.value = data.existingAccount === false
    profilesLoaded.value = true
    return true
  } catch (error: any) {
    errors.profiles = error.message || 'Nuvio profiles could not be loaded.'
    return false
  } finally {
    profilesLoading.value = false
  }
}

generatePassword()

function removeTurnstileWidget() {
  if (turnstileWidgetId && window.turnstile) {
    try {
      window.turnstile.remove(turnstileWidgetId)
    } catch {
      // The widget may already have been removed when its page was closed.
    }
  }
  turnstileWidgetId = null
  turnstileReady.value = false
}

function resetPenguplayConnection() {
  removeTurnstileWidget()
  errors.penguplayCreate = ''
  turnstileLoading.value = false
  penguplayCreateBusy.value = false
  form.penguplayReceipt = ''
  errors.penguplayAuth = ''
}

function loadTurnstileScript(): Promise<void> {
  if (window.turnstile) return Promise.resolve()

  return new Promise((resolve, reject) => {
    let script = document.querySelector<HTMLScriptElement>('script[data-nuvio-turnstile]')
    const timeout = window.setTimeout(() => finish(new Error('Turnstile took too long to load.')), 15_000)

    const finish = (error?: Error) => {
      window.clearTimeout(timeout)
      script?.removeEventListener('load', handleLoad)
      script?.removeEventListener('error', handleError)
      if (error) reject(error)
      else resolve()
    }
    const handleLoad = () => window.turnstile
      ? finish()
      : finish(new Error('Turnstile did not become available.'))
    const handleError = () => finish(new Error('Turnstile could not be loaded.'))

    if (!script) {
      script = document.createElement('script')
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
      script.async = true
      script.defer = true
      script.dataset.nuvioTurnstile = 'true'
      script.addEventListener('load', handleLoad, { once: true })
      script.addEventListener('error', handleError, { once: true })
      document.head.appendChild(script)
      return
    }
    script.addEventListener('load', handleLoad, { once: true })
    script.addEventListener('error', handleError, { once: true })
  })
}

async function renderPenguplayChallenge() {
  if (
    currentView.value !== 'form' ||
    currentPage.value !== 'penguplay' ||
    penguplayConnected.value ||
    turnstileWidgetId ||
    turnstileLoading.value
  ) return

  turnstileLoading.value = true
  errors.penguplayAuth = ''
  try {
    const [response] = await Promise.all([
      fetch(withBase('/api/penguplay/turnstile-config')),
      loadTurnstileScript()
    ])
    const data = await response.json().catch(() => ({}))
    if (!response.ok || typeof data?.siteKey !== 'string' || !data.siteKey) {
      throw new Error(data?.error || t.value.penguLoadError)
    }

    await nextTick()
    if (!turnstileContainer.value || !window.turnstile) return
    turnstileWidgetId = window.turnstile.render(turnstileContainer.value, {
      sitekey: data.siteKey,
      action: 'penguplay-create',
      theme: 'auto',
      size: turnstileContainer.value.clientWidth < 300 ? 'compact' : 'flexible',
      callback: (token: string) => {
        turnstileReady.value = Boolean(token)
        errors.penguplayAuth = ''
      },
      'expired-callback': () => {
        turnstileReady.value = false
        errors.penguplayAuth = t.value.penguExpired
      },
      'error-callback': () => {
        turnstileReady.value = false
        errors.penguplayAuth = t.value.penguLoadError
      }
    })
  } catch (error: any) {
    errors.penguplayAuth = error.message || t.value.penguLoadError
  } finally {
    turnstileLoading.value = false
  }
}

function resetTurnstileChallenge() {
  turnstileReady.value = false
  if (turnstileWidgetId && window.turnstile) window.turnstile.reset(turnstileWidgetId)
}

async function createPenguplayConnection(): Promise<boolean> {
  if (penguplayConnected.value) return true
  penguplayCreateBusy.value = true
  try {
    // The widget may have expired or refreshed while the tab was in the background.
    const token = turnstileWidgetId && window.turnstile && !window.turnstile.isExpired(turnstileWidgetId)
      ? window.turnstile.getResponse(turnstileWidgetId)
      : ''
    if (!token) {
      errors.penguplayAuth = t.value.penguExpired
      resetTurnstileChallenge()
      return false
    }

    const response = await fetch(withBase('/api/penguplay/create'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ turnstileToken: token })
    })
    const data = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(data?.error || 'PenguPlay could not be created.')
    if (typeof data?.receipt !== 'string' || data.receipt.length < 32) {
      throw new Error('The PenguPlay server returned an incomplete response.')
    }

    form.penguplayReceipt = data.receipt
    removeTurnstileWidget()
    return true
  } catch (error: any) {
    // A new widget success must not erase a server error before the user can read it.
    errors.penguplayCreate = error.message || 'PenguPlay could not be created.'
    resetTurnstileChallenge()
    return false
  } finally {
    penguplayCreateBusy.value = false
  }
}

watch([currentView, currentPage, setupPath], async () => {
  if (currentView.value === 'form' && currentPage.value === 'penguplay') {
    await nextTick()
    await renderPenguplayChallenge()
  }
}, { flush: 'post' })

onBeforeUnmount(() => {
  removeTurnstileWidget()
})

function clearErrors() {
  Object.keys(errors).forEach((key) => { errors[key as keyof typeof errors] = '' })
}

function validatePage(page: WizardPage): string | null {
  if (page === 'account') {
    if (!form.email.trim()) {
      errors.email = t.value.emailReqError
      return 'email'
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) {
      errors.email = t.value.emailInvalidError
      return 'email'
    }
    if (form.nuvioPassword.length < 6) {
      errors.nuvioPassword = t.value.passwordMinError
      return 'nuvioPassword'
    }
  }

  if (page === 'profiles' && form.profileIds.length === 0) {
    errors.profiles = t.value.profilesRequiredError
    return 'profiles'
  }

  if (page === 'torbox' && !form.torboxApiKey.trim()) {
    errors.torboxApiKey = t.value.torboxReqError
    return 'torboxApiKey'
  }

  if (page === 'catalog' && form.catalogMode === 'custom') {
    try {
      const url = new URL(form.customCatalogUrl)
      if (url.protocol !== 'https:' || url.username || url.password) throw new Error()
    } catch {
      errors.customCatalogUrl = t.value.customCatalogError
      return 'customCatalogUrl'
    }
  }

  if (page === 'matching' && form.aiostreamsPassword.length < 6) {
    errors.aiostreamsPassword = t.value.aiostreamsPwdMinError
    return 'aiostreamsPassword'
  }

  if (page === 'penguplay' && !penguplayCheckComplete.value) {
    errors.penguplayAuth = t.value.penguManifestError
    return 'penguplayAuth'
  }

  return null
}

async function focusField(field: string | null) {
  if (!field) return
  await nextTick()
  root.value?.querySelector<HTMLElement>('#' + field)?.focus()
}

function openWizardPage(page: WizardPage) {
  const index = wizardPages.value.indexOf(page)
  formPage.value = index >= 0 ? index : 0
}

function revisit(page: WizardPage) {
  if (busy.value) return
  clearErrors()
  globalError.value = null
  lastErrorField.value = null
  openWizardPage(page)
}

function concealSecrets() {
  showNuvioPassword.value = false
  showTorboxApiKey.value = false
  showAioPassword.value = false
}

onDeactivated(concealSecrets)
watch([currentView, currentPage], async () => {
  concealSecrets()
  if (currentPage.value !== 'penguplay' && turnstileWidgetId) removeTurnstileWidget()
  await nextTick()
  if (!root.value?.isConnected) return
  heading.value?.focus({ preventScroll: true })
  if (root.value.getBoundingClientRect().top < 120) root.value.scrollIntoView({ block: 'start' })
}, { flush: 'post' })

async function goNext() {
  if (busy.value) return
  clearErrors()
  globalError.value = null
  lastErrorField.value = null
  const invalidField = validatePage(currentPage.value)
  if (invalidField) {
    await focusField(invalidField)
    return
  }

  if (currentPage.value === 'review') {
    await submitSetup()
    return
  }

  if (currentPage.value === 'account' && !await loadProfileOptions()) {
    globalError.value = errors.profiles
    return
  }

  if (currentPage.value === 'penguplay' && !await createPenguplayConnection()) return

  formPage.value += 1
}

function goBack() {
  clearErrors()
  globalError.value = null
  lastErrorField.value = null
  if (formPage.value === 0) {
    changePath()
    return
  }
  formPage.value -= 1
}

function validateForm(): boolean {
  clearErrors()
  for (const page of wizardPages.value) {
    const invalidField = validatePage(page)
    if (invalidField) {
      openWizardPage(page)
      focusField(invalidField)
      return false
    }
  }
  return true
}

function startOver() {
  resetPenguplayConnection()
  Object.assign(form, {
    email: '',
    nuvioPassword: '',
    torboxApiKey: '',
    aiostreamsPassword: '',
    penguplayReceipt: '',
    tmdbApiKey: '',
    tvdbApiKey: '',
    catalogMode: 'nuvio',
    customCatalogUrl: '',
    profileIds: []
  })
  setupPath.value = null
  setupMode.value = 'simple'
  formPage.value = 0
  generatePassword()
  globalError.value = null
  lastErrorField.value = null
  completedSteps.value = []
  activeStep.value = 'details'
  result.value = null
  resetProfileSelection()
  currentView.value = 'choice'
}

function dismissError() {
  globalError.value = null
  currentView.value = 'form'
  if (lastErrorField.value) {
    const pageByField: Record<string, WizardPage> = {
      email: 'account',
      nuvioPassword: 'account',
      torboxApiKey: 'torbox',
      aiostreamsPassword: 'matching',
      customCatalogUrl: 'catalog',
      profiles: 'profiles',
      penguplayAuth: 'penguplay'
    }
    openWizardPage(pageByField[lastErrorField.value] || 'account')
    focusField(lastErrorField.value)
  }
}

async function submitSetup() {
  if (busy.value || !validateForm()) return

  isSubmitting.value = true
  globalError.value = null
  lastErrorField.value = null
  completedSteps.value = []
  activeStep.value = 'details'
  progressMessage.value = t.value.validating
  currentView.value = 'progress'

  try {
    const payload = setupPath.value === 'https'
      ? {
          setupPath: 'https',
          email: form.email,
          nuvioPassword: form.nuvioPassword,
          penguplayReceipt: form.penguplayReceipt,
          catalogMode: 'nuvio',
          profileIds: form.profileIds
        }
      : setupMode.value === 'simple'
        ? {
            ...form,
            setupPath: 'debrid',
            tmdbApiKey: '',
            tvdbApiKey: '',
            catalogMode: 'nuvio',
            customCatalogUrl: ''
          }
        : { ...form, setupPath: 'debrid' }

    const response = await fetch(withBase('/api/ai/setup'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    })

    if (!response.ok) {
      const errBody = await response.json().catch(() => null)
      throw new Error(errBody?.error || `Request failed with status ${response.status}`)
    }
    if (!response.body) throw new Error('No response stream available.')

    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''

    while (true) {
      const { value, done } = await reader.read()
      buffer += decoder.decode(value || new Uint8Array(), { stream: !done })
      const lines = buffer.split('\n')
      buffer = lines.pop() || ''

      for (const line of lines) {
        if (!line.trim()) continue
        const event = JSON.parse(line)
        if (event.type === 'progress') {
          activeStep.value = event.step
          progressMessage.value = event.message
          const currentIdx = stepsOrder.value.indexOf(event.step)
          completedSteps.value = currentIdx >= 0 ? stepsOrder.value.slice(0, currentIdx) : []
        } else if (event.type === 'error') {
          throw { message: event.message, step: event.step }
        } else if (event.type === 'result') {
          completedSteps.value = [...stepsOrder.value]
          activeStep.value = 'complete'
          result.value = event.data
          currentView.value = 'result'
          isSubmitting.value = false
          return
        }
      }
      if (done) break
    }
    throw new Error('The setup ended before a result was returned.')
  } catch (err: any) {
    isSubmitting.value = false
    const errMsg = err.message || 'An unexpected error occurred.'
    const step = err.step || 'setup'
    globalError.value = errMsg

    if (step === 'torbox' || (step === 'details' && /torbox/i.test(errMsg))) {
      errors.torboxApiKey = errMsg
      lastErrorField.value = 'torboxApiKey'
      openWizardPage('torbox')
    } else if (step === 'penguplay') {
      form.penguplayReceipt = ''
      removeTurnstileWidget()
      errors.penguplayAuth = errMsg
      lastErrorField.value = 'penguplayAuth'
      openWizardPage('penguplay')
    } else if (step === 'profiles') {
      errors.profiles = errMsg
      lastErrorField.value = 'profiles'
      openWizardPage('profiles')
    } else if (step === 'details' && /email/i.test(errMsg)) {
      errors.email = errMsg
      lastErrorField.value = 'email'
      openWizardPage('account')
    } else if (step === 'details' && /aiostreams/i.test(errMsg)) {
      errors.aiostreamsPassword = errMsg
      lastErrorField.value = 'aiostreamsPassword'
      setupMode.value = 'advanced'
      openWizardPage('matching')
    } else if (step === 'details' && /password/i.test(errMsg)) {
      errors.nuvioPassword = errMsg
      lastErrorField.value = 'nuvioPassword'
      openWizardPage('account')
    } else if (step === 'details' && /(catalog|manifest|url)/i.test(errMsg)) {
      errors.customCatalogUrl = errMsg
      lastErrorField.value = 'customCatalogUrl'
      setupMode.value = 'advanced'
      openWizardPage('catalog')
    }
    currentView.value = 'form'
  }
}
</script>

<template>
  <div ref="root" class="wiki-tool not-prose quickstart">
    <button v-if="!hideHeader" type="button" class="quickstart-toggle tool-group"
      :aria-expanded="!isCollapsed" aria-controls="nuvio-quickstart-body" @click="isCollapsed = !isCollapsed">
      <Zap :size="18" aria-hidden="true" />
      {{ t.guidedSetup }}
      <ChevronDown :size="16" aria-hidden="true" />
    </button>

    <div id="nuvio-quickstart-body" v-show="!isCollapsed" class="tool-stack">
      <template v-if="currentView === 'choice'">
        <h2 ref="heading" tabindex="-1">{{ t.question }}</h2>
        <div class="sources">
          <button type="button" class="source tool-panel" @click="selectPath('debrid')">
            <span class="tool-group">
              <span class="source-icon"><CloudLightning :size="20" aria-hidden="true" /></span>
              <strong>{{ t.paidTitle }}</strong>
            </span>
            <span class="tool-muted">{{ t.yesDesc }}</span>
            <span class="source-footer tool-group">
              <span>{{ t.paidLabel }}</span>
              <span class="recommended">{{ t.recommended }}</span>
              <ArrowRight :size="18" aria-hidden="true" />
            </span>
          </button>

          <button type="button" class="source tool-panel" @click="selectPath('https')">
            <span class="tool-group">
              <span class="source-icon"><Globe :size="20" aria-hidden="true" /></span>
              <strong>{{ t.freeTitle }}</strong>
            </span>
            <span class="tool-muted">{{ t.noDesc }}</span>
            <span class="source-footer tool-group">
              <span>{{ t.freeLabel }}</span>
              <ArrowRight :size="18" aria-hidden="true" />
            </span>
          </button>
        </div>
      </template>

      <div v-else-if="currentView === 'form'" class="wizard tool-panel">
        <nav class="step-nav" :aria-label="t.stepsLabel">
          <div class="step-heading">
            <strong>{{ setupPath === 'https' ? t.freeTitle : t.paidTitle }}</strong>
            <span class="tool-hint">{{ wizardStepLabel }}</span>
          </div>
          <ol>
            <li v-for="(page, i) of wizardPages" :key="page">
              <button type="button" :disabled="i >= formPage || busy"
                :aria-current="page === currentPage ? 'step' : undefined" @click="revisit(page)">
                <span><Check v-if="i < formPage" :size="14" aria-hidden="true" /><template v-else>{{ i + 1 }}</template></span>
                <span>{{ stepLabels[page] }}</span>
              </button>
            </li>
          </ol>
          <div class="step-track" aria-hidden="true">
            <span v-for="(page, i) of wizardPages" :key="page" :class="{ filled: i <= formPage }"></span>
          </div>
        </nav>

        <form class="tool-stack" :aria-busy="busy" novalidate @submit.prevent="goNext">
          <header class="heading">
            <h2 ref="heading" tabindex="-1">{{ pageTitle }}</h2>
            <p class="tool-muted">{{ pageDescription }}</p>
          </header>

          <div v-if="globalError" class="notice error" role="alert">
            <CircleAlert :size="18" aria-hidden="true" />
            <div>
              <strong>{{ t.setupStopped }}</strong>
              <p>{{ globalError }}</p>
            </div>
            <button type="button" class="tool-btn tool-btn--sm" @click="dismissError">
              {{ lastErrorField ? t.checkFieldBtn : t.dismiss }}
            </button>
          </div>

          <template v-if="currentPage === 'account'">
            <div class="field">
              <label for="email">{{ t.emailLabel }}</label>
              <input id="email" v-model="form.email" type="email" class="tool-input" :placeholder="t.emailPlaceholder"
                autocomplete="email" required :readonly="profilesLoading" :aria-invalid="Boolean(errors.email)"
                :aria-describedby="errors.email ? 'email-error' : undefined" @input="handleAccountInput('email')" />
              <p v-if="errors.email" id="email-error" class="error" role="alert">{{ errors.email }}</p>
            </div>
            <div class="field">
              <label for="nuvioPassword">{{ t.passwordLabel }}</label>
              <div class="secret-field">
                <input id="nuvioPassword" v-model="form.nuvioPassword" class="tool-input"
                  :type="showNuvioPassword ? 'text' : 'password'" :placeholder="t.passwordPlaceholder"
                  autocomplete="current-password" required :readonly="profilesLoading" :aria-invalid="Boolean(errors.nuvioPassword)"
                  :aria-describedby="errors.nuvioPassword ? 'nuvio-password-error' : undefined" @input="handleAccountInput('nuvioPassword')" />
                <button type="button" class="tool-btn" :aria-label="showNuvioPassword ? t.hideNuvioPassword : t.showNuvioPassword"
                  @click="showNuvioPassword = !showNuvioPassword">
                  <EyeOff v-if="showNuvioPassword" aria-hidden="true" /><Eye v-else aria-hidden="true" />
                </button>
              </div>
              <p v-if="errors.nuvioPassword" id="nuvio-password-error" class="error" role="alert">{{ errors.nuvioPassword }}</p>
            </div>
            <p class="security tool-hint"><LockKeyhole :size="15" aria-hidden="true" />{{ t.security }}</p>
          </template>

          <template v-else-if="currentPage === 'profiles'">
            <p v-if="profileLookupFallback" class="notice" role="status">
              <CircleAlert :size="18" aria-hidden="true" />{{ t.profilesFallback }}
            </p>
            <fieldset id="profiles" class="options" tabindex="-1" :aria-label="t.profilesPageTitle"
              :aria-invalid="Boolean(errors.profiles)" :aria-describedby="errors.profiles ? 'profile-error' : undefined">
              <label v-for="profile in profileOptions" :key="profile.profileIndex">
                <input v-model="form.profileIds" type="checkbox" :value="profile.profileIndex" @change="errors.profiles = ''" />
                <span>
                  <strong>{{ profile.name }}</strong>
                  <span v-if="profile.usesPrimaryAddons" class="tool-hint">{{ t.profileSharesPrimary }}</span>
                </span>
              </label>
            </fieldset>
            <p v-if="errors.profiles" id="profile-error" class="error" role="alert">{{ errors.profiles }}</p>
            <p v-if="sharedProfileSelected" class="tool-hint">{{ t.sharedNote }}</p>
          </template>

          <template v-else-if="currentPage === 'torbox'">
            <div class="field">
              <div class="label-row tool-group">
                <label for="torboxApiKey">{{ t.torboxKeyLabel }}</label>
                <a href="https://torbox.app/settings" target="_blank" rel="noopener noreferrer">
                  {{ t.torboxHelpLink }} <ExternalLink :size="14" aria-hidden="true" />
                </a>
              </div>
              <div class="secret-field">
                <input id="torboxApiKey" v-model="form.torboxApiKey" class="tool-input" :type="showTorboxApiKey ? 'text' : 'password'"
                  :placeholder="t.torboxKeyPlaceholder" autocomplete="off" spellcheck="false" required
                  :aria-invalid="Boolean(errors.torboxApiKey)" :aria-describedby="errors.torboxApiKey ? 'torbox-error' : undefined"
                  @input="errors.torboxApiKey = ''" />
                <button type="button" class="tool-btn" :aria-label="showTorboxApiKey ? t.hideTorboxApiKey : t.showTorboxApiKey"
                  @click="showTorboxApiKey = !showTorboxApiKey">
                  <EyeOff v-if="showTorboxApiKey" aria-hidden="true" /><Eye v-else aria-hidden="true" />
                </button>
              </div>
              <p v-if="errors.torboxApiKey" id="torbox-error" class="error" role="alert">{{ errors.torboxApiKey }}</p>
            </div>
            <p class="tool-hint">
              <a href="https://torbox.app/subscription?referral=41d1ac85-ee5e-4699-9f0a-92e67cbc2fb2"
                target="_blank" rel="noopener noreferrer sponsored">
                {{ t.torboxRefDesc }} <ExternalLink :size="14" aria-hidden="true" />
              </a>
            </p>
          </template>

          <fieldset v-else-if="currentPage === 'mode'" class="options" :aria-label="t.modeLabel">
            <label>
              <input name="setup-mode" type="radio" value="simple" :checked="setupMode === 'simple'" @change="setSetupMode('simple')" />
              <span><strong>{{ t.simpleMode }}</strong><span class="tool-hint">{{ t.simpleModeDesc }}</span></span>
            </label>
            <label>
              <input name="setup-mode" type="radio" value="advanced" :checked="setupMode === 'advanced'" @change="setSetupMode('advanced')" />
              <span><strong>{{ t.advancedMode }}</strong><span class="tool-hint">{{ t.advancedModeDesc }}</span></span>
            </label>
          </fieldset>

          <template v-else-if="currentPage === 'catalog'">
            <label class="field">
              <span>{{ t.catalogLabel }}</span>
              <select v-model="form.catalogMode" class="tool-input" @change="errors.customCatalogUrl = ''">
                <option value="nuvio">{{ t.catalogNuvio }}</option>
                <option value="cinemeta">{{ t.catalogCinemeta }}</option>
                <option value="none">{{ t.catalogNone }}</option>
                <option value="custom">{{ t.catalogCustom }}</option>
              </select>
              <span class="tool-hint">{{ t.catalogHelp }}</span>
            </label>
            <div v-if="form.catalogMode === 'custom'" class="field">
              <label for="customCatalogUrl">{{ t.customCatalogLabel }}</label>
              <input id="customCatalogUrl" v-model="form.customCatalogUrl" class="tool-input" type="url" required
                :placeholder="t.customCatalogPlaceholder" autocomplete="url" :aria-invalid="Boolean(errors.customCatalogUrl)"
                :aria-describedby="errors.customCatalogUrl ? 'custom-catalog-error' : undefined" @input="errors.customCatalogUrl = ''" />
              <p v-if="errors.customCatalogUrl" id="custom-catalog-error" class="error" role="alert">{{ errors.customCatalogUrl }}</p>
            </div>
          </template>

          <template v-else-if="currentPage === 'matching'">
            <div class="matching">
              <label class="field">
                <span>{{ t.tmdbLabel }}</span>
                <input id="tmdbApiKey" v-model="form.tmdbApiKey" type="password" class="tool-input" :placeholder="t.optional" autocomplete="off" />
              </label>
              <label class="field">
                <span>{{ t.tvdbLabel }}</span>
                <input id="tvdbApiKey" v-model="form.tvdbApiKey" type="password" class="tool-input" :placeholder="t.optional" autocomplete="off" />
              </label>
            </div>
            <p class="tool-hint">{{ t.advancedDesc }}</p>
            <div class="field">
              <div class="label-row tool-group">
                <label for="aiostreamsPassword">{{ t.aiostreamsPwdLabel }}</label>
                <button type="button" class="tool-btn tool-btn--sm tool-btn--quiet" @click="generatePassword">
                  <RotateCcw aria-hidden="true" />{{ t.regenerate }}
                </button>
              </div>
              <div class="secret-field">
                <input id="aiostreamsPassword" v-model="form.aiostreamsPassword" class="tool-input" :type="showAioPassword ? 'text' : 'password'"
                  autocomplete="off" spellcheck="false" required :aria-invalid="Boolean(errors.aiostreamsPassword)"
                  :aria-describedby="errors.aiostreamsPassword ? 'aiostreams-password-error' : 'aiostreams-password-help'" @input="errors.aiostreamsPassword = ''" />
                <button type="button" class="tool-btn" :aria-label="(showAioPassword ? t.hide : t.show) + ' ' + t.aiostreamsPwdLabel"
                  @click="showAioPassword = !showAioPassword">
                  <EyeOff v-if="showAioPassword" aria-hidden="true" /><Eye v-else aria-hidden="true" />
                </button>
              </div>
              <p v-if="errors.aiostreamsPassword" id="aiostreams-password-error" class="error" role="alert">{{ errors.aiostreamsPassword }}</p>
              <p v-else id="aiostreams-password-help" class="tool-hint">{{ t.aiostreamsPwdHelp }}</p>
            </div>
          </template>

          <template v-else-if="currentPage === 'penguplay'">
            <div v-if="penguplayConnected" class="security success">
              <ShieldCheck :size="18" aria-hidden="true" />
              <div><strong>{{ t.penguConnected }}</strong><p class="tool-hint">{{ t.penguConnectedDesc }}</p></div>
            </div>
            <div v-else>
              <p v-if="turnstileLoading" class="tool-muted" role="status">{{ t.penguChecking }}</p>
              <div id="penguplayAuth" ref="turnstileContainer" tabindex="-1"></div>
            </div>
            <p v-if="errors.penguplayCreate || errors.penguplayAuth" class="error" role="alert">
              {{ errors.penguplayCreate || errors.penguplayAuth }}
            </p>
            <p class="security tool-hint"><LockKeyhole :size="15" aria-hidden="true" />{{ t.privacyFree }}</p>
          </template>

          <template v-else-if="currentPage === 'review'">
            <dl class="review">
              <div v-for="item in reviewItems" :key="item.label">
                <dt class="tool-hint">{{ item.label }}</dt>
                <dd>{{ item.value }}</dd>
                <dd v-if="item.page" class="edit">
                  <button type="button" class="tool-btn tool-btn--quiet tool-btn--sm" :aria-label="t.edit + ': ' + item.label"
                    @click="revisit(item.page)">{{ t.edit }}</button>
                </dd>
              </div>
            </dl>
            <p v-if="sharedProfileSelected" class="notice"><CircleAlert :size="17" aria-hidden="true" />{{ t.sharedNote }}</p>
            <p class="security tool-hint"><LockKeyhole :size="15" aria-hidden="true" />{{ setupPath === 'https' ? t.privacyFree : t.privacyPaid }}</p>
          </template>

          <div class="actions tool-group">
            <button class="tool-btn tool-btn--quiet" type="button" :disabled="busy" @click="goBack">
              <ArrowLeft aria-hidden="true" />{{ t.back }}
            </button>
            <button type="submit" class="tool-btn tool-btn--primary" :disabled="busy || (currentPage === 'penguplay' && !penguplayCheckComplete)">
              <LoaderCircle v-if="busy" class="spinner" aria-hidden="true" />
              {{ profilesLoading ? t.profilesLoading : penguplayCreateBusy ? t.penguVerifying :
                currentPage === 'review' ? (setupPath === 'https' ? t.submitFree : t.submitPaid) : t.continue }}
              <ArrowRight v-if="!busy && currentPage !== 'review'" aria-hidden="true" />
            </button>
          </div>
        </form>
      </div>

      <section v-else-if="currentView === 'progress'" class="tool-panel tool-stack">
        <div class="heading">
          <h2 ref="heading" tabindex="-1">{{ t.buildingTitle }}</h2>
          <p role="status" class="tool-muted">{{ progressMessage }}</p>
        </div>
        <ol class="progress-list">
          <li v-for="step in progressSteps" :key="step.id" class="tool-group"
            :class="{ success: completedSteps.includes(step.id) }" :aria-current="activeStep === step.id ? 'step' : undefined">
            <CircleCheck v-if="completedSteps.includes(step.id)" :size="18" aria-hidden="true" />
            <LoaderCircle v-else-if="activeStep === step.id" :size="18" class="spinner" aria-hidden="true" />
            <Circle v-else :size="18" aria-hidden="true" />
            {{ step.label }}
          </li>
        </ol>
      </section>

      <section v-else-if="currentView === 'result' && result" class="tool-panel tool-stack">
        <div class="heading">
          <h2 ref="heading" tabindex="-1" class="tool-group"><CircleCheck class="success" :size="22" aria-hidden="true" />{{ t.readyTitle }}</h2>
          <p v-if="lang.startsWith('nl')" class="tool-muted">
            {{ result.email }} is {{ result.nuvioAccountCreated ? 'aangemaakt' : 'gekoppeld' }}.
            {{ result.addons.join(' en ') }} {{ result.addons.length === 1 ? 'is' : 'zijn' }} geïnstalleerd op {{ result.installedProfiles }} profiel{{ result.installedProfiles === 1 ? '' : 'en' }}.
          </p>
          <p v-else class="tool-muted">
            {{ result.email }} was {{ result.nuvioAccountCreated ? 'created' : 'connected' }}.
            {{ result.addons.join(' and ') }} {{ result.addons.length === 1 ? 'was' : 'were' }} installed on {{ result.installedProfiles }} profile{{ result.installedProfiles === 1 ? '' : 's' }}.
          </p>
        </div>
        <template v-if="result.nuvioAccountCreated || result.aiostreamsManifest || result.aiostreamsPassword">
          <div class="heading">
            <h3>{{ t.yourCredentials }}</h3>
            <p class="tool-muted">{{ t.credentialsNote }}</p>
          </div>
          <SetupValue v-if="result.aiostreamsManifest" :label="t.aioManifestLabel" :value="result.aiostreamsManifest" />
          <SetupValue v-if="result.nuvioAccountCreated && result.nuvioPassword" :label="t.nuvioPasswordLabel" :value="result.nuvioPassword" />
          <SetupValue v-if="result.aiostreamsPassword" :label="t.aiostreamsPasswordLabel" :value="result.aiostreamsPassword" />
        </template>
        <div class="tool-group">
          <a v-if="resultConfigureUrl" class="tool-btn tool-btn--primary" :href="resultConfigureUrl" target="_blank" rel="noopener noreferrer">
            {{ t.openAioSettings }} <ExternalLink aria-hidden="true" />
          </a>
          <button class="tool-btn" type="button" @click="startOver"><RotateCcw aria-hidden="true" />{{ t.startOver }}</button>
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped>
.quickstart {
  container: quickstart / inline-size;
  scroll-margin-block-start: 16px;
}
.quickstart:has(.quickstart-toggle) { margin-block: 20px; }
.quickstart-toggle {
  width: 100%;
  min-height: 44px;
  padding-block: 8px;
  border-block: 1px solid var(--color-fd-border);
  text-align: start;
  font-weight: 600;
}
.quickstart-toggle > :first-child { color: var(--color-fd-primary); }
.quickstart-toggle > :last-child { margin-inline-start: auto; }
.quickstart-toggle[aria-expanded="true"] { margin-bottom: 16px; }
.quickstart-toggle[aria-expanded="true"] > :last-child { transform: rotate(180deg); }
.quickstart strong { font-weight: 600; }
.quickstart :is(ol, dl, dd) { padding: 0; margin: 0; list-style: none; }
.quickstart svg { flex: none; }
.quickstart h2:focus { outline: none; }

.sources { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
.source { display: flex; flex-direction: column; gap: 16px; text-align: start; transition: border-color .15s; }
.source:hover { border-color: var(--color-fd-primary); }
.source > :first-child { gap: 12px; }
.source > :first-child strong { font-size: 16px; line-height: 1.35; flex: 1 1 130px; }
.source-icon {
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  border-radius: 8px;
  border: 1px solid var(--color-fd-border);
  background: var(--color-fd-muted);
}
.source:hover .source-icon { background: var(--color-fd-accent); color: var(--color-fd-primary); }
.source-footer { min-height: 25px; width: 100%; margin-top: auto; font-size: 13px; font-weight: 500; }
.source-footer svg { margin-inline-start: auto; color: var(--color-fd-primary); }
.recommended {
  padding: 2px 8px;
  border-radius: 6px;
  color: var(--color-fd-primary);
  background: var(--color-fd-accent);
}

.wizard { display: grid; gap: 24px; grid-template-columns: minmax(0, 1fr); }
.step-heading, .label-row, .actions { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
.step-nav ol { display: none; }
.step-track { display: flex; gap: 5px; margin-block-start: 10px; }
.step-track span { flex: 1; background: var(--color-fd-secondary); height: 4px; border-radius: 8px; }
.step-track .filled { background: var(--color-fd-primary); }
.heading, .field { display: grid; grid-template-columns: minmax(0, 1fr); gap: 6px; }
.field > label, .field > span:not(.tool-hint), .label-row > label { font-weight: 500; }
.quickstart a:not(.tool-btn) { display: inline-flex; gap: 4px; align-items: center; font-size: 13px; }
.secret-field { display: grid; grid-template-columns: minmax(0, 1fr) 40px; gap: 8px; }
.secret-field button { padding: 0; }
.security, .notice { display: flex; align-items: flex-start; gap: 8px; }
.security svg, .notice svg { margin-block-start: 2px; }
.notice {
  font-size: 13px;
  color: var(--tool-warning);
  border-radius: 8px;
  background: color-mix(in srgb, currentColor 7%, transparent);
  padding: 12px;
}
.notice > div { flex: 1 1 140px; min-width: 0; }
.notice:has(button) { flex-wrap: wrap; }
.error { color: var(--tool-danger); font-size: 13px; }
.success { color: var(--tool-success); }
.options { display: grid; gap: 8px; }
.options label {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px;
  border: 1px solid var(--color-fd-border);
  border-radius: 8px;
  cursor: pointer;
}
.options label:hover { border-color: var(--color-fd-primary); }
.options label:has(input:checked) { background: var(--color-fd-accent); border-color: color-mix(in srgb, var(--color-fd-primary) 38%, transparent); }
.options input { flex: none; width: 16px; height: 16px; }
.options .tool-hint { display: block; margin-top: 2px; }
.matching { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.review > div { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 2px 8px; padding-block: 10px; }
.review > div + div { border-top: 1px solid var(--color-fd-border); }
.review dd { grid-column: 1; font-weight: 500; }
.review .edit { grid-area: 1 / 2 / 3; }
.actions { border-top: 1px solid var(--color-fd-border); padding-top: 16px; }
.progress-list { display: grid; gap: 12px; color: var(--color-fd-muted-foreground); }
.progress-list li[aria-current] { color: var(--color-fd-primary); font-weight: 500; }
@media (prefers-reduced-motion: no-preference) {
  .spinner { animation: quickspin 1s linear infinite; }
}
@keyframes quickspin { to { transform: rotate(360deg); } }

@container quickstart (min-width: 740px) {
  .wizard { grid-template-columns: minmax(190px, 24%) minmax(0, 1fr); gap: 32px; }
  .step-nav { border-inline-end: 1px solid var(--color-fd-border); padding-inline-end: 16px; }
  .step-heading { flex-direction: column; align-items: flex-start; gap: 4px; }
  .step-track { display: none; }
  .step-nav ol { margin-top: 16px; display: grid; gap: 4px; }
  .step-nav button {
    display: flex;
    gap: 10px;
    align-items: center;
    width: 100%;
    padding-block: 7px;
    text-align: start;
    color: var(--color-fd-muted-foreground);
  }
  .step-nav button:disabled { opacity: 1; cursor: default; }
  .step-nav button span:first-child {
    display: grid;
    place-items: center;
    flex: none;
    width: 24px;
    height: 24px;
    border-radius: 50%;
    font-size: 13px;
    background: var(--color-fd-secondary);
  }
  .step-nav button svg { color: var(--tool-success); }
  .step-nav button[aria-current], .step-nav button:enabled:hover { color: var(--color-fd-primary); font-weight: 500; }
  .step-nav button[aria-current] span:first-child { color: white; background: var(--tool-action); }
}
@container quickstart (max-width: 530px) {
  .sources, .matching { grid-template-columns: minmax(0, 1fr); gap: 12px; }
  .source { gap: 12px; }
}
@container quickstart (max-width: 395px) {
  .actions { display: grid; grid-template-columns: auto minmax(0, 1fr); }
  .actions .tool-btn { padding-inline: 8px; }
  .wizard { gap: 16px; }
}
</style>
