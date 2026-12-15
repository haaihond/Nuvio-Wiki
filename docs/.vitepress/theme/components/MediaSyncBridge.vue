<script setup lang="ts">
import {
  computed,
  nextTick,
  onActivated,
  onBeforeUnmount,
  onDeactivated,
  onMounted,
  reactive,
  ref
} from 'vue'
import { useData, withBase } from 'vitepress'
import {
  ArrowRight, ArrowRightLeft, ChevronDown, CircleAlert, CircleCheck, CircleX, Coffee,
  Copy, ExternalLink, Eye, FileArchive, LoaderCircle, LockKeyhole, ScanSearch, Star
} from '@lucide/vue'
import {
  SERVICE_DEFINITIONS,
  endpointFingerprint,
  routeLabel,
  serviceIdsForSlot,
  summarizeScopes,
  validateEndpointPair,
  type BridgeSlot,
  type ServiceId,
  type SyncScopes
} from './mediaBridgeCore'
import {
  type MediaBridgePreviewPlan,
  type PreviewDiagnosticKey,
  type PreviewRow
} from './mediaBridgePlan'
import {
  createJellyfinConnection,
  createNuvioConnection,
  createPlexConnection,
  createPlexPinLink,
  createStremioDeviceLink,
  createStremioLinkedConnection,
  createStremioConnection,
  identifyOAuthConnection,
  readPlexPinLink,
  readStremioDeviceLink,
  signInNuvio,
  signInJellyfin,
  signInPlex,
  signInStremio,
  selectPlexServer,
  type BridgeConnection,
  type BridgeIssue,
  type PlexPinLink,
  type PushResult,
  type SimklCredentials,
  type StremioDeviceLink,
  type TraktCredentials
} from './mediaBridgeProviders'
import { mediaBridgeEngine } from './media-bridge/engine'
import { remapperStatus, type RemapperReview } from './media-bridge/remapper'
import { parseTraktExportZip } from './media-bridge/trakt-export'
import {
  migrateStremioNuvioAddons,
  previewStremioNuvioAddons,
  type StremioNuvioAddonMigrationResult,
  type StremioNuvioAddonPlan
} from './stremioNuvioMigration'

const props = withDefaults(defineProps<{
  defaultExpanded?: boolean
  hideTip?: boolean
  hideHeader?: boolean
  sourceService?: ServiceId
  destinationService?: ServiceId
  lockRoute?: boolean
  enableAddonMigration?: boolean
  defaultAddonMigrationSelected?: boolean
  migrationMode?: boolean
}>(), {
  defaultExpanded: false,
  hideTip: false,
  hideHeader: false,
  sourceService: 'trakt',
  destinationService: 'nuvio',
  lockRoute: false,
  enableAddonMigration: false,
  defaultAddonMigrationSelected: false,
  migrationMode: false
})

// In the two integration guides the embedded bridge sits under an h4.
const sectionHeading = computed(() => props.hideHeader ? 'h2' : 'h5')
const { lang, isDark } = useData()
const isDutch = computed(() => String(lang.value || '').startsWith('nl'))
const syncCopy = computed(() => isDutch.value ? {
  title: 'Sync Bridge',
  subtitle: 'Verplaats kijkgeschiedenis, voortgang en opgeslagen titels tussen Simkl, Stremio, Trakt, Plex, Jellyfin en Nuvio.',
  info: 'Koppel een bron en bestemming. Bekijk eerst de wijzigingen of synchroniseer direct met de standaardinstellingen. Je bestaande gegevens blijven behouden.',
  matching: 'Titels en afleveringen koppelen',
  standard: 'Standaard',
  strict: 'Alleen bevestigde koppelingen met Remapper',
  remapperHelp: 'Controleert ID’s en afleveringsnummers, ook voor anime. Onduidelijke koppelingen en gesplitste afleveringen worden overgeslagen. Bekijk eerst het voorbeeld.',
  remapperPrivacy: 'Alleen als je dit inschakelt, gaan de catalogus-ID’s en afleveringsnummers van je selectie via de wiki naar Remapper. Die kunnen laten zien wat je kijkt. Inloggegevens, kijkmomenten en voortgang worden niet meegestuurd.',
  remapperChecking: 'Beschikbaarheid controleren…',
  remapperDisabled: 'Remapper is niet ingesteld op deze wiki. De standaardmethode blijft beschikbaar.',
  remapperOffline: 'Remapper is nu niet bereikbaar.',
  remapperRetry: 'Opnieuw proberen',
  remapperPreview: 'Controleer eerst de koppelingen in het voorbeeld.',
  remapperRevision: 'Remapper · versie',
  noVerifiedChanges: 'Geen bevestigde wijzigingen om te synchroniseren.',
  simklImportAccess: 'Importeren naar Simkl vereist een Simkl Pro- of VIP-account. Exporteren vanuit Simkl is voor iedereen beschikbaar.',
  simklUpgrade: 'Koop Simkl Pro of VIP',
  source: 'Bron',
  destination: 'Bestemming',
  chooseService: 'Kies dienst',
  connect: 'Verbinden',
  connecting: 'Verbinden…',
  disconnect: 'Ontkoppelen',
  connected: 'Verbonden',
  email: 'E-mailadres',
  password: 'Wachtwoord',
  profile: 'Nuvio-profiel',
  plexServer: 'Plex-server',
  jellyfinServerUrl: 'Jellyfin-server-URL',
  jellyfinUsername: 'Gebruikersnaam',
  jellyfinConnect: 'Gebruik de HTTPS-URL waarmee deze browser je Jellyfin-server kan bereiken. Je inloggegevens gaan rechtstreeks naar die server.',
  missingConnections: 'Verbind beide accounts om door te gaan.',
  missingScope: 'Kies minstens één onderdeel.',
  unsupported: 'Niet beschikbaar voor',
  change: 'wijziging',
  changes: 'wijzigingen',
  showRows: 'Resultaten filteren',
  allItems: 'Alle items',
  onlyChanges: 'Alleen wijzigingen',
  noMatches: 'Geen items met dit resultaat.',
  shared: 'gedeeld',
  profileFallback: 'Profiel',
  syncDetails: 'Wat wordt er overgezet?',
  loginWindow: 'Je logt in via een nieuw venster.',
  sameService: 'Gebruik twee verschillende accounts, Nuvio-profielen, Plex-servers of Jellyfin-servers. Opent de koppeling opnieuw het eerste account, log dan bij die dienst uit en verbind de bestemming opnieuw.',
  scopes: 'Wat wil je verplaatsen?',
  history: 'Kijkgeschiedenis',
  historyHelp: 'Bekeken films en afleveringen',
  progress: 'Verder kijken',
  progressHelp: 'De nieuwste actieve afspeelpositie',
  library: 'Opgeslagen titels',
  libraryHelp: 'Watchlist, collectie of bibliotheek',
  addons: 'Add-ons',
  addonsHelp: 'Geïnstalleerde Stremio-add-ons die Nuvio kan bereiken',
  addonPrivacy: 'Add-on-URL’s kunnen persoonlijke configuratietokens bevatten. Als je dit inschakelt, worden ze rechtstreeks van Stremio naar je Nuvio-profiel gekopieerd en nooit door deze site opgeslagen.',
  addonPreviewTitle: 'Add-onmigratie',
  addonSource: 'Stremio-add-ons',
  addonNew: 'Nieuw voor Nuvio',
  addonKept: 'Nuvio behouden',
  addonSkipped: 'Overgeslagen',
  preview: 'Wijzigingen bekijken',
  previewing: 'Gegevens vergelijken…',
  sync: 'Synchronisatie uitvoeren',
  syncing: 'Synchroniseren…',
  reset: 'Voorbeeld wissen',
  sourceItems: 'Bronitems',
  add: 'Toevoegen',
  update: 'Bijwerken',
  present: 'Al aanwezig',
  remapped: 'Herkoppeld',
  skipped: 'Overgeslagen',
  warnings: 'Waarschuwingen',
  previewTitle: 'Synchronisatievoorbeeld',
  scope: 'Bereik',
  titleCol: 'Titel',
  outcome: 'Resultaat',
  detail: 'Details',
  troubleshooting: 'Probleemoplossingsdetails',
  diagSourceEpisode: 'Bronaflevering',
  diagResolvedSource: 'Opgeloste bronaflevering',
  diagEpisodeTitle: 'Afleveringstitel',
  diagVideoId: 'Video-ID',
  diagMediaIds: 'Media-ID’s',
  diagCanonicalKey: 'Canonieke bronsleutel',
  diagCatalogSizes: 'Catalogusgrootte',
  diagVideoIdMatches: 'Overeenkomsten op video-ID',
  diagCoordinateMatches: 'Overeenkomsten op seizoen/aflevering',
  diagAbsoluteMatches: 'Overeenkomsten op absoluut nummer',
  diagTitleMatches: 'Overeenkomsten op titel',
  diagFuzzyTitleMatches: 'Sterk gelijkende titels',
  diagSequenceCandidate: 'Volgorde-kandidaat',
  diagSequenceAnchors: 'Bevestigende afleveringen',
  diagUpdateReason: 'Reden voor bijwerken',
  diagSourceState: 'Bronstatus',
  diagDestinationState: 'Huidige bestemmingsstatus',
  diagChanges: 'Geplande wijzigingen',
  diagSourceIds: 'Bron-ID’s',
  diagDestinationIds: 'Bestemmings-ID’s',
  previous: 'Vorige',
  next: 'Volgende',
  page: 'Pagina',
  activity: 'Activiteit',
  copyActivity: 'Logs kopiëren',
  activityCopied: 'Gekopieerd',
  activityCopyFailed: 'Kopiëren mislukt',
  result: 'Synchronisatie voltooid',
  resultWarnings: 'Synchronisatie voltooid met meldingen',
  finishedWarnings: 'Synchronisatie voltooid met meldingen.',
  secureShort: 'Je browser voert de synchronisatie uit',
  secure: 'Je wachtwoord gaat rechtstreeks naar de gekozen dienst. Deze site bewaart geen wachtwoorden, tokens of gesynchroniseerde gegevens.',
  caveat: 'De nieuwste bekeken status wordt verplaatst; afzonderlijke herhaalde afspeelbeurten worden samengevoegd. Trakt-collecties worden opgeslagen titels; benoemde lijsten en beoordelingen blijven bij hun eigen dienst. Plex en Jellyfin kunnen alleen status schrijven voor titels die al op de verbonden server staan.',
  noChanges: 'Er zijn geen nieuwe of nieuwere items om te synchroniseren.',
  traktZipHelpBefore: 'Of gebruik het .zip-bestand uit je ',
  traktZipHelpLink: 'Trakt-gegevensexport',
  traktZipHelpAfter: '. Het bestand wordt alleen lokaal in je browser gelezen.',
  traktZipChoose: 'Trakt ZIP kiezen',
  stremioDevice: 'Gebruik de apparaatkoppeling van Stremio, zodat deze pagina je wachtwoord nooit ontvangt.',
  plexDevice: 'Meld je aan bij Plex en kies daarna de mediaserver die je wilt synchroniseren.',
  openPlex: 'Open Plex-goedkeuring',
  waitingPlex: 'Wachten op Plex-goedkeuring…',
  openStremio: 'Open Stremio-goedkeuring',
  waitingStremio: 'Wachten op Stremio-goedkeuring…',
  passwordFallback: 'Gebruik in plaats daarvan e-mail en wachtwoord',
  providerNotes: 'Koppelings- en providermeldingen',
  preparingSync: 'Synchronisatie voorbereiden…',
  verifyingSync: 'Bestemming controleren…',
  keepOpen: 'Laat deze pagina open terwijl je gegevens worden vergeleken, geschreven en gecontroleerd.',
  syncFailed: 'Synchronisatie mislukt',
  backToBridge: 'Terug naar Sync Bridge',
  syncNotes: 'Synchronisatiemeldingen',
  syncNotesIntro: 'De synchronisatie is voltooid. Deze meldingen leggen uit welke items zijn overgeslagen of niet konden worden gecontroleerd.',
  note: 'melding',
  notes: 'meldingen',
  moreAffected: 'meer',
  supportMessage: 'Hopelijk heeft Sync Bridge het verplaatsen wat makkelijker gemaakt. Als het heeft geholpen, zou een GitHub-ster of een kop koffie veel betekenen.',
  supportStarButton: 'Geef een GitHub-ster',
  supportButton: 'Trakteer op koffie'
} : {
  title: 'Sync Bridge',
  subtitle: 'Move watch history, playback progress, and saved titles between Simkl, Stremio, Trakt, Plex, Jellyfin, and Nuvio.',
  info: 'Connect both accounts. Preview changes first or sync right away with standard matching. Your existing data is kept.',
  matching: 'Title and episode matching',
  standard: 'Standard',
  strict: 'Require verified matches with Remapper',
  remapperHelp: 'Check IDs and episode numbering, including anime. Uncertain matches and split episodes are skipped. A preview is required.',
  remapperPrivacy: 'If enabled, the wiki sends the selected catalog IDs and episode numbers to Remapper. These can reveal what you watch. No credentials, watch dates or playback progress are sent to it.',
  remapperChecking: 'Checking availability…',
  remapperDisabled: 'Remapper is not configured on this wiki. Standard matching is still available.',
  remapperOffline: 'Remapper is currently unavailable.',
  remapperRetry: 'Try again',
  remapperPreview: 'Preview the matches before syncing.',
  remapperRevision: 'Remapper · revision',
  noVerifiedChanges: 'No verified changes to sync.',
  simklImportAccess: 'Importing to Simkl requires a Simkl Pro or VIP account. Exporting from Simkl is available to everyone.',
  simklUpgrade: 'Get Simkl Pro or VIP',
  source: 'Source',
  destination: 'Destination',
  chooseService: 'Choose service',
  connect: 'Connect',
  connecting: 'Connecting…',
  disconnect: 'Disconnect',
  connected: 'Connected',
  email: 'Email address',
  password: 'Password',
  profile: 'Nuvio profile',
  plexServer: 'Plex server',
  jellyfinServerUrl: 'Jellyfin server URL',
  jellyfinUsername: 'Username',
  jellyfinConnect: 'Use the HTTPS URL this browser can reach for your Jellyfin server. Your credentials go directly to that server.',
  missingConnections: 'Connect both accounts to continue.',
  missingScope: 'Select at least one category to continue.',
  unsupported: 'Not available for',
  change: 'change',
  changes: 'changes',
  showRows: 'Filter results',
  allItems: 'All items',
  onlyChanges: 'Changes only',
  noMatches: 'No items have this outcome.',
  shared: 'shared',
  profileFallback: 'Profile',
  syncDetails: 'How transfers work',
  loginWindow: 'Sign in through the window that opens.',
  sameService: 'Use two different accounts, Nuvio profiles, Plex servers, or Jellyfin servers. If sign-in reopens the first account, sign out at that service and reconnect the destination.',
  scopes: 'What should move?',
  history: 'Watch history',
  historyHelp: 'Watched movies and episodes',
  progress: 'Continue watching',
  progressHelp: 'The newest active playback position',
  library: 'Saved titles',
  libraryHelp: 'Watchlist, collection, or library membership',
  addons: 'Add-ons',
  addonsHelp: 'Installed Stremio add-ons that Nuvio can reach',
  addonPrivacy: 'Add-on URLs can contain private configuration tokens. When enabled, they are copied directly from Stremio to your Nuvio profile and are never stored by this site.',
  addonPreviewTitle: 'Add-on migration',
  addonSource: 'Stremio add-ons',
  addonNew: 'New to Nuvio',
  addonKept: 'Nuvio kept',
  addonSkipped: 'Skipped',
  preview: 'Preview changes',
  previewing: 'Comparing data…',
  sync: 'Run sync',
  syncing: 'Syncing…',
  reset: 'Clear preview',
  sourceItems: 'Source items',
  add: 'Add',
  update: 'Update',
  present: 'Already there',
  remapped: 'Remapped',
  skipped: 'Skipped',
  warnings: 'Warnings',
  previewTitle: 'Sync preview',
  scope: 'Scope',
  titleCol: 'Title',
  outcome: 'Outcome',
  detail: 'Details',
  troubleshooting: 'Troubleshooting details',
  diagSourceEpisode: 'Source episode',
  diagResolvedSource: 'Resolved source episode',
  diagEpisodeTitle: 'Episode title',
  diagVideoId: 'Video ID',
  diagMediaIds: 'Media IDs',
  diagCanonicalKey: 'Canonical source key',
  diagCatalogSizes: 'Catalog sizes',
  diagVideoIdMatches: 'Video ID matches',
  diagCoordinateMatches: 'Season/episode matches',
  diagAbsoluteMatches: 'Absolute-number matches',
  diagTitleMatches: 'Episode-title matches',
  diagFuzzyTitleMatches: 'Highly similar titles',
  diagSequenceCandidate: 'Sequence candidate',
  diagSequenceAnchors: 'Sequence anchors',
  diagUpdateReason: 'Why this updates',
  diagSourceState: 'Source state',
  diagDestinationState: 'Current destination state',
  diagChanges: 'Planned changes',
  diagSourceIds: 'Source IDs',
  diagDestinationIds: 'Destination IDs',
  previous: 'Previous',
  next: 'Next',
  page: 'Page',
  activity: 'Activity',
  copyActivity: 'Copy logs',
  activityCopied: 'Copied',
  activityCopyFailed: 'Copy failed',
  result: 'Sync complete',
  resultWarnings: 'Sync complete with notes',
  finishedWarnings: 'Sync complete with notes.',
  secureShort: 'Sync runs locally in your browser',
  secure: 'Passwords go directly to the service you choose. This site never saves passwords, tokens or synced data.',
  caveat: 'Only your latest watch is transferred, not each replay. Trakt collections become saved titles. Named lists and ratings stay with their service. Plex and Jellyfin can only update titles already on the connected server.',
  noChanges: 'There are no new or newer items to sync.',
  traktZipHelpBefore: 'Or use the .zip file from your ',
  traktZipHelpLink: 'Trakt data export',
  traktZipHelpAfter: '. The file is read only in your browser.',
  traktZipChoose: 'Choose Trakt ZIP',
  stremioDevice: 'Use Stremio’s device link so this page never receives your password.',
  plexDevice: 'Sign in with Plex, then choose the media server you want to sync.',
  openPlex: 'Open Plex approval',
  waitingPlex: 'Waiting for Plex approval…',
  openStremio: 'Open Stremio approval',
  waitingStremio: 'Waiting for Stremio approval…',
  passwordFallback: 'Use email and password instead',
  providerNotes: 'Mapping and provider notes',
  preparingSync: 'Preparing your sync…',
  verifyingSync: 'Verifying the destination…',
  keepOpen: 'Keep this page open while your data is compared, written, and verified.',
  syncFailed: 'Sync failed',
  backToBridge: 'Back to Sync Bridge',
  syncNotes: 'Sync notes',
  syncNotesIntro: 'The sync completed. These notes explain items that were skipped or could not be verified.',
  note: 'note',
  notes: 'notes',
  moreAffected: 'more',
  supportMessage: 'I hope Sync Bridge made the move a little easier. If it helped, a GitHub star or a coffee would mean a lot.',
  supportStarButton: 'Leave a GitHub star',
  supportButton: 'Buy me a coffee'
})

const copy = computed(() => {
  const base = syncCopy.value
  if (!props.migrationMode) return base

  return isDutch.value ? {
    ...base,
    source: 'Van Stremio',
    destination: 'Naar Nuvio',
    connected: 'Klaar',
    scopes: 'Kies wat je wilt meenemen',
    preview: 'Migratie controleren',
    previewing: 'Migratievoorbeeld maken…',
    sync: 'Migreren naar Nuvio',
    syncing: 'Migreren…',
    reset: 'Voorbeeld wissen',
    sourceItems: 'Stremio-items',
    previewTitle: 'Migratievoorbeeld',
    activity: 'Migratieactiviteit',
    result: 'Migratie voltooid',
    resultWarnings: 'Migratie voltooid met meldingen',
    finishedWarnings: 'Migratie voltooid met meldingen.',
    secureShort: 'De migratie draait lokaal in je browser',
    secure: 'Je inloggegevens en migratiedata blijven in dit browsertabblad. Ze gaan rechtstreeks naar Stremio en Nuvio en worden nooit door deze site opgeslagen.',
    caveat: 'Je bestaande Nuvio-gegevens blijven behouden. Alleen ontbrekende of nieuwere status uit Stremio wordt toegevoegd of bijgewerkt; herhaalde afspeelbeurten worden samengevoegd tot de nieuwste bekeken status.',
    noChanges: 'Nuvio is al bijgewerkt voor de gekozen onderdelen.',
    providerNotes: 'Migratiemeldingen',
    preparingSync: 'Je migratie voorbereiden…',
    verifyingSync: 'Nuvio controleren…',
    keepOpen: 'Laat deze pagina open terwijl je gegevens worden vergeleken, gemigreerd en gecontroleerd.',
    syncFailed: 'Migratie mislukt',
    backToBridge: 'Terug naar migratie',
    syncNotes: 'Migratiemeldingen',
    syncNotesIntro: 'De migratie is voltooid. Deze meldingen leggen uit welke items zijn overgeslagen of niet konden worden gecontroleerd.'
  } : {
    ...base,
    source: 'From Stremio',
    destination: 'To Nuvio',
    connected: 'Ready',
    scopes: 'Choose what to bring',
    preview: 'Review migration',
    previewing: 'Preparing migration preview…',
    sync: 'Migrate to Nuvio',
    syncing: 'Migrating…',
    reset: 'Clear preview',
    sourceItems: 'Stremio items',
    previewTitle: 'Migration preview',
    activity: 'Migration activity',
    result: 'Migration complete',
    resultWarnings: 'Migration complete with notes',
    finishedWarnings: 'Migration complete with notes.',
    secureShort: 'Migration runs locally in your browser',
    secure: 'Sign-in details go directly to Stremio and Nuvio. This site never saves your credentials or migration data.',
    caveat: 'Your existing Nuvio data is kept. Only missing or newer state from Stremio is added or updated; repeated plays are combined into the latest watched state.',
    noChanges: 'Nuvio is already up to date for the selected categories.',
    providerNotes: 'Migration notes',
    preparingSync: 'Preparing your migration…',
    verifyingSync: 'Checking Nuvio…',
    keepOpen: 'Keep this page open while your data is compared, migrated, and checked.',
    syncFailed: 'Migration failed',
    backToBridge: 'Back to migration',
    syncNotes: 'Migration notes',
    syncNotesIntro: 'The migration completed. These notes explain items that were skipped or could not be checked.'
  }
})

const bridgeSlots: readonly BridgeSlot[] = ['source', 'destination']
const SERVICE_LOGOS: Record<ServiceId, string> = {
  simkl: '/service-logos/simkl.ico',
  stremio: '/service-logos/stremio.png',
  trakt: '/service-logos/trakt.svg',
  plex: '/service-logos/plex.svg',
  jellyfin: '/service-logos/jellyfin.svg',
  nuvio: '/logo-contrast.png'
}
const isCollapsed = ref(!props.defaultExpanded)
const selectedService = reactive<Record<BridgeSlot, ServiceId>>({
  source: props.sourceService,
  destination: props.destinationService
})
const connections = reactive<Record<BridgeSlot, BridgeConnection | null>>({
  source: null,
  destination: null
})
const forms = reactive<Record<BridgeSlot, {
  email: string
  password: string
  serverUrl: string
  username: string
}>>({
  source: { email: '', password: '', serverUrl: '', username: '' },
  destination: { email: '', password: '', serverUrl: '', username: '' }
})
const connectionBusy = reactive<Record<BridgeSlot, boolean>>({ source: false, destination: false })
const connectionAttempt = reactive<Record<BridgeSlot, number>>({ source: 0, destination: 0 })
const stremioLinks = reactive<Record<BridgeSlot, StremioDeviceLink | null>>({ source: null, destination: null })
const stremioLinkAttempt = reactive<Record<BridgeSlot, number>>({ source: 0, destination: 0 })
const plexLinks = reactive<Record<BridgeSlot, PlexPinLink | null>>({ source: null, destination: null })
const plexLinkAttempt = reactive<Record<BridgeSlot, number>>({ source: 0, destination: 0 })
const scopes = reactive<SyncScopes>({ history: true, progress: true, library: true })
const addonMigrationSelected = ref(props.defaultAddonMigrationSelected)
const globalError = ref('')
const statusMessage = ref('')
const actionBusy = ref<'preview' | 'sync' | null>(null)
const preview = ref<MediaBridgePreviewPlan | null>(null)
const addonPreview = ref<StremioNuvioAddonPlan | null>(null)
const addonResult = ref<StremioNuvioAddonMigrationResult | null>(null)
const previewSignature = ref('')
const remapperSelected = ref(false)
const remapperReview = ref<RemapperReview>()
const remapperState = ref<'idle' | 'checking' | 'ready' | 'disabled' | 'offline'>('idle')
const remapperSupported = computed(() => !props.migrationMode && !props.enableAddonMigration
  && ['nuvio', 'stremio'].includes(selectedService.destination))
const useRemapper = computed(() => remapperSupported.value && remapperSelected.value)
const providerIssues = ref<BridgeIssue[]>([])
const extraMigrationIssues = ref<Array<{
  label: string
  itemLabel?: string
  status: 'warning' | 'note'
  reason: string
}>>([])
const syncResult = ref<PushResult | null>(null)
const activity = ref<string[]>([])
const activityCopyStatus = ref<'idle' | 'copied' | 'failed'>('idle')
const syncViewOpen = ref(false)
const activeEditor = ref(true)
const syncView = ref<HTMLDialogElement | null>(null)
const syncAction = ref<HTMLButtonElement | null>(null)
const previewHeading = ref<HTMLElement | null>(null)
const previewFilter = ref<'all' | 'changes' | 'skipped' | 'present'>('all')
const previewPage = ref(1)
const previewPageSize = 50

interface OAuthTransaction {
  slot: BridgeSlot
  service: 'trakt' | 'simkl'
  popup: Window
  timer: ReturnType<typeof setInterval>
  closeTimer?: ReturnType<typeof setTimeout>
}

const oauthTransactions = new Map<string, OAuthTransaction>()
const stremioPopups: Record<BridgeSlot, Window | null> = { source: null, destination: null }
const plexPopups: Record<BridgeSlot, Window | null> = { source: null, destination: null }
const componentMounted = ref(false)
let activityCopyResetTimer: ReturnType<typeof setTimeout> | null = null

const endpointValidation = computed(() => validateEndpointPair(
  connections.source,
  connections.destination
))
const sameService = computed(() => selectedService.source === selectedService.destination)
const routeName = computed(() => routeLabel(selectedService.source, selectedService.destination))
const routeScopeSupport = computed<SyncScopes>(() => {
  const summary = summarizeScopes(selectedService.source, selectedService.destination, scopes)
  return {
    history: Boolean(summary.find(item => item.scope === 'history')?.supported),
    progress: Boolean(summary.find(item => item.scope === 'progress')?.supported),
    library: Boolean(summary.find(item => item.scope === 'library')?.supported)
  }
})
const effectiveScopes = computed<SyncScopes>(() => ({
  history: scopes.history && routeScopeSupport.value.history,
  progress: scopes.progress && routeScopeSupport.value.progress,
  library: scopes.library && routeScopeSupport.value.library
}))
const enabledScopeCount = computed(() => Object.values(effectiveScopes.value).filter(Boolean).length)
const addonScopeSupported = computed(() => Boolean(
  props.enableAddonMigration
  && selectedService.source === 'stremio'
  && selectedService.destination === 'nuvio'
))
const effectiveAddonMigration = computed(() => (
  addonScopeSupported.value && addonMigrationSelected.value
))
const enabledMigrationScopeCount = computed(() => (
  enabledScopeCount.value + (effectiveAddonMigration.value ? 1 : 0)
))
const routeLocked = computed(() => Boolean(
  actionBusy.value || connectionBusy.source || connectionBusy.destination
))
const currentSignature = computed(() => JSON.stringify({
  source: endpointFingerprint(connections.source),
  destination: endpointFingerprint(connections.destination),
  services: selectedService,
  scopes: effectiveScopes.value,
  remapper: useRemapper.value,
  addons: effectiveAddonMigration.value
}))
const transferCount = computed(() => preview.value
  ? preview.value.transfer.history.length
    + preview.value.transfer.progress.length
    + preview.value.transfer.library.length
  : 0
)
function changeSummary(count: number) {
  return `${count} ${count === 1 ? copy.value.change : copy.value.changes}`
}
const skippedIssueCount = computed(() => providerIssues.value.filter(issue => (
  issue.status === 'unresolved' || issue.status === 'ambiguous'
)).length)
const warningIssueCount = computed(() => providerIssues.value.filter(issue => (
  issue.status === 'warning'
)).length)
const canPreview = computed(() => (
  endpointValidation.value.valid
  && enabledMigrationScopeCount.value > 0
  && !actionBusy.value
))
const canSync = computed(() => canPreview.value && (!useRemapper.value || (
  remapperReview.value && previewSignature.value === currentSignature.value && transferCount.value > 0
)))
const syncHasWarnings = computed(() => Boolean(
  syncResult.value && (
    providerIssues.value.some(issue => issue.status !== 'note')
    || extraMigrationIssues.value.some(issue => issue.status === 'warning')
  )
))
const syncHasNotes = computed(() => Boolean(
  syncResult.value && (providerIssues.value.length || extraMigrationIssues.value.length)
))
const syncNoteCount = computed(() => providerIssues.value.length + extraMigrationIssues.value.length)
const finishedIssueGroups = computed(() => {
  const groups = new Map<string, BridgeIssue & { count: number; mediaLabels: string[] }>()
  for (const issue of providerIssues.value) {
    const key = `${issue.scope}\u0000${issue.status}\u0000${issue.reason}`
    const existing = groups.get(key)
    const mediaLabel = formatIssueMedia(issue)
    if (existing) {
      existing.count++
      if (mediaLabel && existing.mediaLabels.length < 3 && !existing.mediaLabels.includes(mediaLabel)) {
        existing.mediaLabels.push(mediaLabel)
      }
      continue
    }
    groups.set(key, {
      ...issue,
      count: 1,
      mediaLabels: mediaLabel ? [mediaLabel] : []
    })
  }
  return [...groups.values()]
})
const latestActivity = computed(() => activity.value[activity.value.length - 1] || statusMessage.value)
const filteredRows = computed(() => {
  const rows = preview.value?.rows ?? []
  switch (previewFilter.value) {
    case 'changes': return rows.filter(row => row.outcome === 'add' || row.outcome === 'update')
    case 'skipped': return rows.filter(row => row.outcome === 'unresolved' || row.outcome === 'ambiguous')
    case 'present': return rows.filter(row => row.outcome === 'already-present')
    default: return rows
  }
})
const previewRows = computed(() => {
  const start = (previewPage.value - 1) * previewPageSize
  return filteredRows.value.slice(start, start + previewPageSize)
})
const previewPages = computed(() => Math.max(
  1,
  Math.ceil(filteredRows.value.length / previewPageSize)
))
const previewIssueDetails = computed(() => {
  const rows = preview.value?.rows || []
  return providerIssues.value.map(issue => ({
    issue,
    mediaLabel: formatIssueMedia(issue),
    previewRow: previewRowForIssue(issue, rows)
  }))
})

const resultCounts = computed(() => {
  if (!syncResult.value) return ''
  const { history, progress, library } = syncResult.value.written
  const labels = copy.value
  const counts = []
  if (effectiveScopes.value.history) counts.push(`${labels.history}: ${history}`)
  if (effectiveScopes.value.progress) counts.push(`${labels.progress}: ${progress}`)
  if (effectiveScopes.value.library) counts.push(`${labels.library}: ${library}`)
  if (effectiveAddonMigration.value) counts.push(`${labels.addons}: ${addonResult.value?.written || 0}`)
  return counts.join(' · ')
})

function serviceName(slot: BridgeSlot) {
  return SERVICE_DEFINITIONS[selectedService[slot]].label
}

function toggleScope(scope: keyof SyncScopes) {
  if (routeLocked.value || !routeScopeSupport.value[scope]) return
  scopes[scope] = !scopes[scope]
  clearPreview()
}

function slotLabel(slot: BridgeSlot) {
  return slot === 'source' ? copy.value.source : copy.value.destination
}

function diagnosticLabel(key: PreviewDiagnosticKey): string {
  const labels: Record<PreviewDiagnosticKey, string> = {
    sourceEpisode: copy.value.diagSourceEpisode,
    resolvedSource: copy.value.diagResolvedSource,
    episodeTitle: copy.value.diagEpisodeTitle,
    videoId: copy.value.diagVideoId,
    mediaIds: copy.value.diagMediaIds,
    canonicalKey: copy.value.diagCanonicalKey,
    catalogSizes: copy.value.diagCatalogSizes,
    videoIdMatches: copy.value.diagVideoIdMatches,
    coordinateMatches: copy.value.diagCoordinateMatches,
    absoluteMatches: copy.value.diagAbsoluteMatches,
    titleMatches: copy.value.diagTitleMatches,
    fuzzyTitleMatches: copy.value.diagFuzzyTitleMatches,
    sequenceCandidate: copy.value.diagSequenceCandidate,
    sequenceAnchors: copy.value.diagSequenceAnchors,
    updateReason: copy.value.diagUpdateReason,
    sourceState: copy.value.diagSourceState,
    destinationState: copy.value.diagDestinationState,
    changes: copy.value.diagChanges,
    sourceIds: copy.value.diagSourceIds,
    destinationIds: copy.value.diagDestinationIds
  }
  return labels[key]
}

function serviceLogo(service: ServiceId) {
  // The collapsed bridge in integration guides is pre-rendered. Match its
  // light markup until hydration, then apply the reader's saved theme.
  if (service === 'nuvio' && componentMounted.value && isDark.value) return withBase('/logo.png')
  return withBase(SERVICE_LOGOS[service])
}

function servicesForSlot(slot: BridgeSlot) {
  if (props.lockRoute) return [selectedService[slot]]
  return serviceIdsForSlot(slot)
}

function handleServiceChange(slot: BridgeSlot, event: Event) {
  selectService(slot, (event.target as HTMLSelectElement).value as ServiceId)
}

function appendLog(message: string) {
  activity.value.push(`${new Date().toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  })}  ${message}`)
  if (activity.value.length > 250) activity.value.splice(0, activity.value.length - 250)
  activityCopyStatus.value = 'idle'
}

function copyActivityFallback(value: string): boolean {
  if (typeof document === 'undefined') return false
  const field = document.createElement('textarea')
  field.value = value
  field.setAttribute('readonly', '')
  field.style.position = 'fixed'
  field.style.opacity = '0'
  document.body.appendChild(field)
  field.select()
  try {
    return document.execCommand('copy')
  } catch {
    return false
  } finally {
    field.remove()
  }
}

async function copyActivityLogs() {
  const value = activity.value.join('\n')
  if (!value) return
  let copied = false
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value)
      copied = true
    } else {
      copied = copyActivityFallback(value)
    }
  } catch {
    copied = copyActivityFallback(value)
  }
  activityCopyStatus.value = copied ? 'copied' : 'failed'
  if (activityCopyResetTimer) clearTimeout(activityCopyResetTimer)
  activityCopyResetTimer = setTimeout(() => {
    activityCopyStatus.value = 'idle'
    activityCopyResetTimer = null
  }, 2000)
}

function wait(ms: number) {
  return new Promise(resolve => setTimeout(resolve, ms))
}

function openSyncView() {
  syncViewOpen.value = true
  // The native modal keeps keyboard focus and the rest of the site inert during a write.
  void nextTick(() => syncView.value?.showModal())
}

function closeSyncView() {
  if (actionBusy.value === 'sync') return
  syncView.value?.close()
  syncViewOpen.value = false
  // The initiating button is disabled during a write, so browser focus restoration can miss it.
  void nextTick(() => syncAction.value?.focus({ preventScroll: true }))
}

async function checkRemapper() {
  if (remapperState.value === 'checking' || remapperSelected.value) return
  remapperState.value = 'checking'
  try {
    remapperState.value = await remapperStatus() === null ? 'disabled' : 'ready'
  } catch {
    remapperState.value = 'offline'
  }
}

function changeMatching() {
  clearPreview()
  globalError.value = ''
  statusMessage.value = ''
}

function clearPreview() {
  preview.value = null
  remapperReview.value = undefined
  addonPreview.value = null
  addonResult.value = null
  previewSignature.value = ''
  providerIssues.value = []
  extraMigrationIssues.value = []
  syncResult.value = null
  previewPage.value = 1
}

function selectService(slot: BridgeSlot, service: ServiceId) {
  if (selectedService[slot] === service) return
  disconnect(slot, false)
  selectedService[slot] = service
  clearPreview()
  globalError.value = ''
}

function cancelOAuthForSlot(slot: BridgeSlot) {
  for (const [state, transaction] of oauthTransactions) {
    if (transaction.slot !== slot) continue
    oauthTransactions.delete(state)
    clearInterval(transaction.timer)
    if (transaction.closeTimer) clearTimeout(transaction.closeTimer)
    if (!transaction.popup.closed) transaction.popup.close()
  }
}

function disconnect(slot: BridgeSlot, record = true) {
  const connection = connections[slot]
  remapperSelected.value = false
  const stremioPopup = stremioPopups[slot]
  if (stremioPopup && !stremioPopup.closed) stremioPopup.close()
  stremioPopups[slot] = null
  const plexPopup = plexPopups[slot]
  if (plexPopup && !plexPopup.closed) plexPopup.close()
  plexPopups[slot] = null
  connections[slot] = null
  forms[slot].password = ''
  connectionBusy[slot] = false
  connectionAttempt[slot]++
  stremioLinks[slot] = null
  stremioLinkAttempt[slot]++
  plexLinks[slot] = null
  plexLinkAttempt[slot]++
  cancelOAuthForSlot(slot)
  clearPreview()
  if (record && connection) appendLog(`${slotLabel(slot)} ${connection.service} account disconnected.`)
}

async function connectStremioDevice(slot: BridgeSlot) {
  if (selectedService[slot] !== 'stremio') return
  const attempt = ++stremioLinkAttempt[slot]
  const popup = window.open('about:blank', `stremio-${slot}-link`, 'width=720,height=780')
  if (!popup) {
    globalError.value = 'Allow popups for this site, then try again.'
    return
  }
  stremioPopups[slot] = popup
  connectionBusy[slot] = true
  globalError.value = ''
  appendLog(`Creating a secure Stremio device link for the ${slotLabel(slot).toLowerCase()}...`)
  try {
    const deviceLink = await createStremioDeviceLink()
    if (
      !componentMounted.value
      || attempt !== stremioLinkAttempt[slot]
      || selectedService[slot] !== 'stremio'
    ) {
      if (!popup.closed) popup.close()
      return
    }
    if (popup.closed) throw new Error('The Stremio approval window was closed.')
    stremioLinks[slot] = deviceLink
    popup.location.replace(deviceLink.link)
    popup.focus()
    appendLog('Approve the request in the Stremio link window. The bridge is waiting for the account key...')
    for (let poll = 0; poll < 120; poll++) {
      if (attempt !== stremioLinkAttempt[slot] || selectedService[slot] !== 'stremio') return
      if (popup.closed) throw new Error('The Stremio approval window was closed before linking finished.')
      const authKey = await readStremioDeviceLink(deviceLink.code)
      if (authKey) {
        connections[slot] = await createStremioLinkedConnection(slot, authKey)
        stremioLinks[slot] = null
        clearPreview()
        appendLog(`Stremio device linked for the ${slotLabel(slot).toLowerCase()}.`)
        statusMessage.value = `${slotLabel(slot)} connected.`
        if (!popup.closed) popup.close()
        return
      }
      await wait(1_500)
    }
    throw new Error('The Stremio device link expired. Start a new connection and approve it within three minutes.')
  } catch (error: any) {
    if (attempt !== stremioLinkAttempt[slot]) return
    if (!popup.closed) popup.close()
    stremioLinks[slot] = null
    globalError.value = error.message
    appendLog(`Stremio device link failed: ${error.message}`)
  } finally {
    if (stremioPopups[slot] === popup) stremioPopups[slot] = null
    if (attempt === stremioLinkAttempt[slot]) connectionBusy[slot] = false
  }
}

async function connectPlex(slot: BridgeSlot) {
  if (selectedService[slot] !== 'plex') return
  const attempt = ++plexLinkAttempt[slot]
  const popup = window.open('about:blank', `plex-${slot}-link`, 'width=720,height=780')
  if (!popup) {
    globalError.value = 'Allow popups for this site, then try again.'
    return
  }
  plexPopups[slot] = popup
  connectionBusy[slot] = true
  globalError.value = ''
  appendLog(`Creating a Plex sign-in link for the ${slotLabel(slot).toLowerCase()}...`)
  try {
    const pin = await createPlexPinLink()
    if (!componentMounted.value || attempt !== plexLinkAttempt[slot] || selectedService[slot] !== 'plex') {
      if (!popup.closed) popup.close()
      return
    }
    if (popup.closed) throw new Error('The Plex approval window was closed.')
    plexLinks[slot] = pin
    popup.location.replace(pin.link)
    popup.focus()
    appendLog('Approve the request with Plex. The bridge is waiting for the account token...')
    for (let poll = 0; poll < 180; poll++) {
      if (attempt !== plexLinkAttempt[slot] || selectedService[slot] !== 'plex') return
      const token = await readPlexPinLink(pin)
      if (token) {
        const login = await signInPlex(token, pin.clientIdentifier)
        if (attempt !== plexLinkAttempt[slot] || selectedService[slot] !== 'plex') return
        connections[slot] = createPlexConnection(slot, login)
        plexLinks[slot] = null
        clearPreview()
        const serverName = connections[slot]!.credentials.service === 'plex'
          ? connections[slot]!.credentials.server.name
          : 'the selected server'
        appendLog(`Plex connected to ${serverName}.`)
        statusMessage.value = `${slotLabel(slot)} connected.`
        if (!popup.closed) popup.close()
        return
      }
      if (popup.closed) throw new Error('The Plex approval window was closed before linking finished.')
      await wait(1_000)
    }
    throw new Error('The Plex sign-in link expired. Start a new connection and approve it again.')
  } catch (error: any) {
    if (attempt !== plexLinkAttempt[slot]) return
    if (!popup.closed) popup.close()
    plexLinks[slot] = null
    globalError.value = error.message
    appendLog(`Plex connection failed: ${error.message}`)
  } finally {
    if (plexPopups[slot] === popup) plexPopups[slot] = null
    if (attempt === plexLinkAttempt[slot]) connectionBusy[slot] = false
  }
}

function updatePlexServer(slot: BridgeSlot, event: Event) {
  const connection = connections[slot]
  if (!connection || connection.service !== 'plex') return
  connections[slot] = selectPlexServer(connection, (event.target as HTMLSelectElement).value)
  clearPreview()
}

function oauthUrl(path: string) {
  return new URL(path, window.location.origin).toString()
}

async function connectOAuth(slot: BridgeSlot) {
  const service = selectedService[slot]
  if (service !== 'trakt' && service !== 'simkl') return
  const attempt = ++connectionAttempt[slot]
  // Open synchronously while the click still carries user activation. Waiting
  // for the login-url fetch first causes modern popup blockers to reject it.
  const popup = window.open('about:blank', `${service}-${slot}-sign-in`, 'width=620,height=780')
  if (!popup) {
    globalError.value = 'Allow popups for this site, then try again.'
    return
  }
  connectionBusy[slot] = true
  globalError.value = ''
  appendLog(`Opening ${SERVICE_DEFINITIONS[service].label} authorization for the ${slotLabel(slot).toLowerCase()}...`)
  try {
    const response = await fetch(`/api/${service}/login-url`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ return_origin: window.location.origin })
    })
    const data = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(data?.error || data?.message || `${response.status} ${response.statusText}`)
    if (!data?.url || !data?.state) throw new Error('The authorization server returned an incomplete transaction.')
    if (
      !componentMounted.value
      || attempt !== connectionAttempt[slot]
      || selectedService[slot] !== service
    ) {
      if (!popup.closed) popup.close()
      return
    }
    if (popup.closed) throw new Error('The authorization window was closed.')
    popup.location.replace(data.url)
    const timer = setInterval(() => {
      if (!popup.closed) return
      const transaction = oauthTransactions.get(data.state)
      if (!transaction) return
      clearInterval(transaction.timer)
      if (!transaction.closeTimer) {
        transaction.closeTimer = setTimeout(() => {
          if (oauthTransactions.get(data.state) !== transaction) return
          oauthTransactions.delete(data.state)
          connectionBusy[slot] = false
        }, 3_000)
      }
    }, 500)
    oauthTransactions.set(data.state, { slot, service, popup, timer })
    popup.focus()
  } catch (error: any) {
    if (!popup.closed) popup.close()
    if (attempt !== connectionAttempt[slot]) return
    connectionBusy[slot] = false
    globalError.value = error.message
    appendLog(`${SERVICE_DEFINITIONS[service].label} connection failed: ${error.message}`)
  }
}

async function handleOAuthMessage(event: MessageEvent) {
  if (event.origin !== window.location.origin) return
  const payload = event.data
  if (!payload || payload.status !== 'success' || typeof payload.state !== 'string') return
  const transaction = oauthTransactions.get(payload.state)
  if (!transaction || event.source !== transaction.popup) return
  if (payload.source !== `${transaction.service}-oauth`) return
  oauthTransactions.delete(payload.state)
  clearInterval(transaction.timer)
  if (transaction.closeTimer) clearTimeout(transaction.closeTimer)
  const { slot, service } = transaction
  try {
    const credentials = service === 'trakt'
      ? {
          service: 'trakt',
          clientId: String(payload.client_id || ''),
          tokens: payload.tokens,
          refreshUrl: oauthUrl('/api/trakt/refresh')
        } as TraktCredentials
      : {
          service: 'simkl',
          clientId: String(payload.client_id || ''),
          accessToken: String(payload.tokens?.access_token || payload.tokens?.token || '')
        } as SimklCredentials
    const connection = await identifyOAuthConnection(slot, credentials, selectedService.source)
    connections[slot] = connection
    clearPreview()
    appendLog(`${SERVICE_DEFINITIONS[service].label} connected as ${connection.displayName || connection.accountId}.`)
    statusMessage.value = `${slotLabel(slot)} connected.`
  } catch (error: any) {
    globalError.value = error.message
    appendLog(`${SERVICE_DEFINITIONS[service].label} identity check failed: ${error.message}`)
  } finally {
    connectionBusy[slot] = false
  }
}

async function connectPasswordService(slot: BridgeSlot) {
  const service = selectedService[slot]
  if (service !== 'nuvio' && service !== 'stremio') return
  const email = forms[slot].email.trim()
  const password = forms[slot].password
  if (!email || !password) {
    globalError.value = `Enter the ${SERVICE_DEFINITIONS[service].label} email and password.`
    return
  }
  const attempt = ++connectionAttempt[slot]
  connectionBusy[slot] = true
  globalError.value = ''
  appendLog(`Signing in to ${SERVICE_DEFINITIONS[service].label} for the ${slotLabel(slot).toLowerCase()}...`)
  try {
    if (service === 'nuvio') {
      const login = await signInNuvio(email, password)
      if (attempt !== connectionAttempt[slot] || selectedService[slot] !== service) return
      connections[slot] = createNuvioConnection(slot, login)
    } else {
      const login = await signInStremio(email, password)
      if (attempt !== connectionAttempt[slot] || selectedService[slot] !== service) return
      connections[slot] = createStremioConnection(slot, login)
    }
    clearPreview()
    const connection = connections[slot]!
    appendLog(`${SERVICE_DEFINITIONS[service].label} connected as ${connection.displayName || connection.accountId}.`)
    statusMessage.value = `${slotLabel(slot)} connected.`
  } catch (error: any) {
    if (attempt !== connectionAttempt[slot]) return
    globalError.value = error.message
    appendLog(`${SERVICE_DEFINITIONS[service].label} sign-in failed: ${error.message}`)
  } finally {
    forms[slot].password = ''
    if (attempt === connectionAttempt[slot]) connectionBusy[slot] = false
  }
}

async function connectJellyfin(slot: BridgeSlot) {
  if (selectedService[slot] !== 'jellyfin') return
  const serverUrl = forms[slot].serverUrl.trim()
  const username = forms[slot].username.trim()
  const password = forms[slot].password
  if (!serverUrl || !username || !password) {
    globalError.value = 'Enter the Jellyfin server URL, username, and password.'
    return
  }
  const attempt = ++connectionAttempt[slot]
  connectionBusy[slot] = true
  globalError.value = ''
  appendLog(`Signing in to Jellyfin for the ${slotLabel(slot).toLowerCase()}...`)
  try {
    const login = await signInJellyfin(serverUrl, username, password)
    if (attempt !== connectionAttempt[slot] || selectedService[slot] !== 'jellyfin') return
    connections[slot] = createJellyfinConnection(slot, login)
    clearPreview()
    appendLog(`Jellyfin connected as ${connections[slot]!.displayName || connections[slot]!.accountId}.`)
    statusMessage.value = `${slotLabel(slot)} connected.`
  } catch (error: any) {
    if (attempt !== connectionAttempt[slot]) return
    globalError.value = error.message
    appendLog(`Jellyfin sign-in failed: ${error.message}`)
  } finally {
    forms[slot].password = ''
    if (attempt === connectionAttempt[slot]) connectionBusy[slot] = false
  }
}

function updateNuvioProfile(slot: BridgeSlot, event: Event) {
  const connection = connections[slot]
  if (!connection || connection.service !== 'nuvio') return
  const profileId = Number((event.target as HTMLSelectElement).value)
  const profile = connection.profiles?.find(item => Number(item.profile_index) === profileId)
  const accountName = String(connection.displayName || connection.accountId).split(' · ')[0]
  connections[slot] = {
    ...connection,
    profileId,
    displayName: profile?.name ? `${accountName} · ${profile.name}` : accountName
  }
  clearPreview()
}

async function preparePlan(
  sourceConnection: BridgeConnection,
  destinationConnection: BridgeConnection,
  requestedScopes: SyncScopes
) {
  const prepared = await mediaBridgeEngine.preview({
    source: sourceConnection,
    destination: destinationConnection,
    scopes: requestedScopes,
    remapper: useRemapper.value ? {} : undefined,
    log: appendLog
  })
  return {
    plan: prepared.plan,
    remapper: prepared.remapper,
    destination: prepared.destination,
    issues: prepared.issues
  }
}

async function connectTraktExport(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file || selectedService.source !== 'trakt') return
  const attempt = ++connectionAttempt.source
  connectionBusy.source = true
  globalError.value = ''
  appendLog(`Reading Trakt export ${file.name}...`)
  try {
    const accountId = `zip-${file.lastModified}-${file.size}`
    const parsed = await parseTraktExportZip(file, { accountId })
    if (attempt !== connectionAttempt.source || selectedService.source !== 'trakt') return
    connections.source = {
      slot: 'source',
      service: 'trakt',
      accountId,
      displayName: file.name,
      credentials: {
        service: 'trakt',
        clientId: '',
        tokens: { access_token: '' },
        refreshUrl: '',
        archiveBundle: parsed.bundle,
        archiveWarnings: parsed.warnings
      }
    }
    clearPreview()
    const itemCount = parsed.bundle.history.length
      + parsed.bundle.progress.length
      + parsed.bundle.library.length
    appendLog(`Loaded ${itemCount} items from ${parsed.parsedFiles.length} Trakt export files.`)
    statusMessage.value = `${copy.value.source} connected from ${file.name}.`
  } catch (error: any) {
    if (attempt !== connectionAttempt.source) return
    globalError.value = error?.message || 'The Trakt export could not be read.'
    appendLog(`Trakt export failed: ${globalError.value}`)
  } finally {
    if (attempt === connectionAttempt.source) connectionBusy.source = false
  }
}

function appendIssueLogs(issues: readonly BridgeIssue[]) {
  for (const issue of issues) {
    const media = formatIssueMedia(issue)
    const subject = media ? ` "${media}"` : ''
    const label = issue.status === 'note' ? 'Note' : issue.status === 'warning' ? 'Warning' : 'Skipped'
    appendLog(`${label} ${formatScope(issue.scope).toLowerCase()}${subject}: ${issue.reason}`)
  }
}

function recordAddonSkips(plan: StremioNuvioAddonPlan) {
  for (const skipped of plan.skipped) {
    extraMigrationIssues.value.push({
      label: copy.value.addons,
      itemLabel: skipped.name,
      status: 'note',
      reason: skipped.reason
    })
    appendLog(`Skipped add-on "${skipped.name}": ${skipped.reason}`)
  }
}

function planTransferCount(plan: MediaBridgePreviewPlan) {
  return plan.transfer.history.length
    + plan.transfer.progress.length
    + plan.transfer.library.length
}

async function buildPreview() {
  if (!canPreview.value || !connections.source || !connections.destination) return
  const sourceConnection = connections.source
  const destinationConnection = connections.destination
  const requestedScopes = { ...effectiveScopes.value }
  actionBusy.value = 'preview'
  globalError.value = ''
  statusMessage.value = copy.value.previewing
  activity.value = []
  syncResult.value = null
  addonResult.value = null
  extraMigrationIssues.value = []
  appendLog(`Preparing ${routeName.value}.`)
  try {
    const [prepared, plannedAddons] = await Promise.all([
      enabledScopeCount.value
        ? preparePlan(sourceConnection, destinationConnection, requestedScopes)
        : Promise.resolve(null),
      effectiveAddonMigration.value
        ? previewStremioNuvioAddons(sourceConnection, destinationConnection)
        : Promise.resolve(null)
    ])
    preview.value = prepared?.plan || null
    remapperReview.value = prepared?.remapper
    addonPreview.value = plannedAddons
    providerIssues.value = prepared?.issues || []
    appendIssueLogs(providerIssues.value)
    if (plannedAddons) recordAddonSkips(plannedAddons)
    previewSignature.value = currentSignature.value
    previewFilter.value = 'all'
    previewPage.value = 1
    const changes = (prepared ? planTransferCount(prepared.plan) : 0)
      + (plannedAddons?.additions.length || 0)
    const mappingSkips = prepared?.plan.stats.skipped || 0
    appendLog(`Preview ready: ${changes} changes, ${mappingSkips} mapping skips.`)
    statusMessage.value = `${copy.value.previewTitle}: ${changeSummary(changes)}.`
    void nextTick(() => previewHeading.value?.focus())
  } catch (error: any) {
    preview.value = null
    remapperReview.value = undefined
    addonPreview.value = null
    previewSignature.value = ''
    globalError.value = error.message
    appendLog(`Preview failed: ${error.message}`)
    statusMessage.value = 'Preview failed.'
  } finally {
    actionBusy.value = null
  }
}

async function runSync() {
  if (!canSync.value || !connections.source || !connections.destination) return
  const sourceConnection = connections.source
  const destinationConnection = connections.destination
  const requestedScopes = { ...effectiveScopes.value }
  const remapper = useRemapper.value ? { reviewed: remapperReview.value } : undefined
  remapperReview.value = undefined
  previewSignature.value = ''
  actionBusy.value = 'sync'
  globalError.value = ''
  syncResult.value = null
  providerIssues.value = []
  extraMigrationIssues.value = []
  preview.value = null
  addonPreview.value = null
  addonResult.value = null
  activity.value = []
  statusMessage.value = copy.value.preparingSync
  openSyncView()
  appendLog(`Comparing source and destination for ${routeName.value}...`)
  try {
    let result: PushResult = {
      written: { history: 0, progress: 0, library: 0 },
      issues: [],
      confirmedScopes: []
    }
    let canonicalChanges = 0
    let completedParts = 0
    const failures: string[] = []

    // Install explicitly selected add-ons first so the fresh media comparison
    // can use newly available metadata (notably native Kitsu episode ordering).
    if (effectiveAddonMigration.value) {
      try {
        statusMessage.value = `Migrating ${copy.value.addons.toLowerCase()}…`
        addonResult.value = await migrateStremioNuvioAddons(
          sourceConnection,
          destinationConnection
        )
        recordAddonSkips(addonResult.value.plan)
        completedParts++
        appendLog(`Add-on migration finished. Added ${addonResult.value.written} and preserved ${addonResult.value.plan.destinationCount} existing Nuvio add-ons.`)
      } catch (error: any) {
        const reason = error?.message || 'Add-on migration failed.'
        failures.push(reason)
        extraMigrationIssues.value.push({
          label: copy.value.addons,
          status: 'warning',
          reason
        })
        appendLog(`Add-on migration failed: ${reason}`)
      }
    }

    if (enabledScopeCount.value) {
      try {
        // The engine always takes fresh snapshots. Remapper additionally
        // requires a matching, unexpired review before the first write.
        const engineResult = await mediaBridgeEngine.run({
          source: sourceConnection,
          destination: destinationConnection,
          scopes: requestedScopes,
          remapper,
          log: appendLog,
          onEvent(event) {
            if (event.phase === 'write') statusMessage.value = copy.value.syncing
            if (event.phase === 'verify') statusMessage.value = copy.value.verifyingSync
          }
        })
        result = engineResult
        const prepared = engineResult.prepared
        providerIssues.value = [...prepared.issues, ...engineResult.issues]
        appendIssueLogs(prepared.issues)
        appendIssueLogs(engineResult.issues)
        canonicalChanges = planTransferCount(prepared.plan)
        completedParts++
        appendLog(`Comparison complete: ${canonicalChanges} changes are ready; ${prepared.plan.stats.skipped} items were skipped.`)
      } catch (error: any) {
        const reason = error?.message || 'Media migration failed.'
        failures.push(reason)
        extraMigrationIssues.value.push({
          label: `${copy.value.history}, ${copy.value.progress}, ${copy.value.library}`,
          status: 'warning',
          reason
        })
        appendLog(`Media migration failed: ${reason}`)
      }
    }

    if (!completedParts && failures.length) throw new Error(failures.join(' '))
    syncResult.value = result

    const changes = canonicalChanges + (addonResult.value?.written || 0)
    appendLog(`Sync finished. Wrote ${result.written.history} history, ${result.written.progress} progress, ${result.written.library} saved-title, and ${addonResult.value?.written || 0} add-on records.`)
    statusMessage.value = changes === 0 && !syncHasWarnings.value
      ? copy.value.noChanges
      : syncHasWarnings.value
        ? copy.value.finishedWarnings
        : copy.value.result
  } catch (error: any) {
    globalError.value = error.message
    appendLog(`Sync failed: ${error.message}`)
    statusMessage.value = copy.value.syncFailed
  } finally {
    actionBusy.value = null
  }
}

function formatScope(scope: string) {
  return ({ history: copy.value.history, progress: copy.value.progress, library: copy.value.library } as Record<string, string>)[scope] || scope
}

function formatIssueMedia(issue: BridgeIssue) {
  const media = issue.media
  if (!media) return ''
  const ids = Object.entries(media.ids)
    .filter(([namespace, value]) => namespace !== 'external' && value !== undefined && value !== null && String(value).trim())
    .map(([namespace, value]) => `${namespace}:${value}`)
  for (const [namespace, value] of Object.entries(media.ids.external || {})) {
    if (value !== undefined && value !== null && String(value).trim()) {
      ids.push(`${namespace}:${value}`)
    }
  }
  const title = String(media.title || '').trim() || ids[0] || media.kind
  const year = media.year ? ` (${media.year})` : ''
  const episode = Number.isInteger(media.season) && Number.isInteger(media.episode)
    ? `S${String(media.season).padStart(2, '0')}E${String(media.episode).padStart(2, '0')}`
    : Number.isInteger(media.absoluteEpisode)
      ? `Episode ${media.absoluteEpisode}`
      : ''
  return [
    `${title}${year}`,
    episode,
    String(media.episodeTitle || '').trim()
  ].filter(Boolean).join(' · ')
}

function previewRowForIssue(
  issue: BridgeIssue,
  rows: readonly PreviewRow[]
): PreviewRow | null {
  if (!issue.media || (issue.status !== 'unresolved' && issue.status !== 'ambiguous')) return null
  const matches = (row: PreviewRow) => (
    row.scope === issue.scope
    && row.outcome === issue.status
    && row.detail === issue.reason
  )
  const exact = rows.find(row => matches(row) && row.media === issue.media)
  if (exact) return exact
  return rows.find(row => {
    if (!matches(row)) return false
    const media = issue.media!
    return row.media.kind === media.kind
      && row.media.title === media.title
      && row.media.year === media.year
      && row.media.season === media.season
      && row.media.episode === media.episode
      && row.media.absoluteEpisode === media.absoluteEpisode
      && row.media.videoId === media.videoId
      && JSON.stringify(row.media.ids) === JSON.stringify(media.ids)
  }) || null
}

onMounted(() => {
  componentMounted.value = true
  window.addEventListener('message', handleOAuthMessage)
})
// A browser back/forward action can switch KeepAlive editors even with a modal open.
// Keep the write and its result, but never block another editor with this dialog.
onDeactivated(() => {
  activeEditor.value = false
  syncView.value?.close()
})
onActivated(() => {
  activeEditor.value = true
  if (syncViewOpen.value) openSyncView()
})
onBeforeUnmount(() => {
  componentMounted.value = false
  if (activityCopyResetTimer) clearTimeout(activityCopyResetTimer)
  syncView.value?.close()
  connectionAttempt.source++
  connectionAttempt.destination++
  stremioLinkAttempt.source++
  stremioLinkAttempt.destination++
  plexLinkAttempt.source++
  plexLinkAttempt.destination++
  window.removeEventListener('message', handleOAuthMessage)
  for (const transaction of oauthTransactions.values()) {
    clearInterval(transaction.timer)
    if (transaction.closeTimer) clearTimeout(transaction.closeTimer)
    if (!transaction.popup.closed) transaction.popup.close()
  }
  oauthTransactions.clear()
  for (const slot of bridgeSlots) {
    const popup = stremioPopups[slot]
    if (popup && !popup.closed) popup.close()
    stremioPopups[slot] = null
    const plexPopup = plexPopups[slot]
    if (plexPopup && !plexPopup.closed) plexPopup.close()
    plexPopups[slot] = null
  }
})
</script>

<template>
  <div class="wiki-tool not-prose bridge tool-stack" :class="{ 'bridge-embedded': !hideHeader }">
    <p v-if="!hideTip" class="tool-muted">{{ copy.info }}</p>
    <button
      v-if="!hideHeader"
      type="button"
      class="bridge-toggle tool-panel"
      :aria-expanded="!isCollapsed"
      @click="isCollapsed = !isCollapsed"
    >
      <ArrowRightLeft aria-hidden="true" :size="19" />
      {{ copy.title }}
      <ChevronDown aria-hidden="true" :size="18" />
    </button>

    <div v-show="!isCollapsed" class="tool-stack">
      <p v-if="!hideHeader" class="tool-muted">{{ copy.subtitle }}</p>
      <p class="bridge-privacy tool-hint">
        <LockKeyhole :size="16" aria-hidden="true" />
        <span><strong>{{ copy.secureShort }}.</strong> {{ copy.secure }}</span>
      </p>

      <div class="tool-panel bridge-route">
        <section
          v-for="slot in bridgeSlots"
          :key="slot"
          class="tool-stack endpoint"
          :aria-label="slotLabel(slot)"
        >
          <ArrowRight v-if="slot === 'destination'" class="direction" :size="30" aria-hidden="true" />
          <div class="tool-group bridge-row">
            <component :is="sectionHeading" class="tool-group">
              <img v-if="migrationMode" :src="serviceLogo(selectedService[slot])" alt="" class="service-icon" />
              {{ slotLabel(slot) }}
            </component>
            <span v-if="connections[slot]" class="tool-group connected" role="status">
              <CircleCheck :size="16" aria-hidden="true" /> {{ copy.connected }}
            </span>
          </div>
          <div v-if="!migrationMode" class="service-select">
            <img :src="serviceLogo(selectedService[slot])" alt="" class="service-icon" />
            <select
              class="tool-input"
              :name="`${slot}-service`"
              :aria-label="`${copy.chooseService}: ${slotLabel(slot)}`"
              :disabled="routeLocked || lockRoute"
              :value="selectedService[slot]"
              @change="handleServiceChange(slot, $event)"
            >
              <option v-for="service in servicesForSlot(slot)" :key="service" :value="service">
                {{ SERVICE_DEFINITIONS[service].label }}
              </option>
            </select>
            <ChevronDown :size="16" aria-hidden="true" />
          </div>

          <p v-if="slot === 'destination' && selectedService[slot] === 'simkl' && selectedService.source !== 'nuvio'" class="tool-hint">
            {{ copy.simklImportAccess }}
            <a href="https://simkl.com/vip/?invite-from=8786941" target="_blank" rel="noopener noreferrer sponsored">{{ copy.simklUpgrade }}</a>
          </p>

          <template v-if="connections[slot]">
            <div class="tool-group bridge-row">
              <div>
                <strong>{{ connections[slot]!.displayName || connections[slot]!.accountId }}</strong>
                <p v-if="connections[slot]!.displayName && connections[slot]!.displayName !== connections[slot]!.accountId" class="tool-hint">
                  {{ serviceName(slot) }} · {{ connections[slot]!.accountId }}
                </p>
              </div>
              <button
                type="button"
                class="tool-btn tool-btn--sm"
                :aria-label="`${copy.disconnect} ${slotLabel(slot)} ${serviceName(slot)}`"
                :disabled="routeLocked"
                @click="disconnect(slot)"
              >
                {{ copy.disconnect }}
              </button>
            </div>
            <label v-if="connections[slot]!.service === 'nuvio'" class="bridge-field">
              {{ copy.profile }}
              <select
                class="tool-input"
                :value="connections[slot]!.profileId"
                :aria-label="`${slotLabel(slot)} ${copy.profile}`"
                :disabled="routeLocked"
                @change="updateNuvioProfile(slot, $event)"
              >
                <option v-for="profile in connections[slot]!.profiles" :key="profile.profile_index" :value="profile.profile_index">
                  {{ profile.name || `${copy.profileFallback} ${profile.profile_index}` }}
                </option>
              </select>
            </label>
            <label v-if="connections[slot]!.service === 'plex'" class="bridge-field">
              {{ copy.plexServer }}
              <select
                class="tool-input"
                :value="connections[slot]!.serverId"
                :aria-label="`${slotLabel(slot)} ${copy.plexServer}`"
                :disabled="routeLocked"
                @change="updatePlexServer(slot, $event)"
              >
                <option v-for="server in connections[slot]!.servers" :key="server.id" :value="server.id">
                  {{ server.name }}{{ server.owned ? '' : ` · ${copy.shared}` }}
                </option>
              </select>
            </label>
          </template>

          <template v-else>
            <template v-if="['trakt', 'simkl'].includes(selectedService[slot])">
              <p class="tool-hint">{{ copy.loginWindow }}</p>
              <button
                class="tool-btn"
                type="button"
                :aria-label="`${copy.connect} ${serviceName(slot)} ${slotLabel(slot)}`"
                :disabled="connectionBusy[slot]"
                @click="connectOAuth(slot)"
              >
                <ExternalLink :size="16" aria-hidden="true" />
                {{ connectionBusy[slot] ? copy.connecting : `${copy.connect} ${serviceName(slot)}` }}
              </button>
              <div v-if="slot === 'source' && selectedService.source === 'trakt'" class="tool-stack archive">
                <p class="tool-hint">
                  {{ copy.traktZipHelpBefore }}<a
                    href="https://app.trakt.tv/settings/data?mode=media"
                    target="_blank"
                    rel="noopener noreferrer"
                  >{{ copy.traktZipHelpLink }}</a>{{ copy.traktZipHelpAfter }}
                </p>
                <label class="tool-btn file-picker" :aria-disabled="connectionBusy.source">
                  <FileArchive aria-hidden="true" /> {{ copy.traktZipChoose }}
                  <input
                    type="file"
                    accept=".zip,application/zip"
                    :disabled="connectionBusy.source"
                    @change="connectTraktExport"
                  />
                </label>
              </div>
            </template>

            <template v-if="selectedService[slot] === 'stremio' || selectedService[slot] === 'plex'">
              <p class="tool-hint">{{ selectedService[slot] === 'stremio' ? copy.stremioDevice : copy.plexDevice }}</p>
              <a v-if="stremioLinks[slot]" :href="stremioLinks[slot]!.link" target="_blank" rel="noopener noreferrer">
                {{ copy.openStremio }} · {{ stremioLinks[slot]!.code }}
              </a>
              <a v-if="plexLinks[slot]" :href="plexLinks[slot]!.link" target="_blank" rel="noopener noreferrer">
                {{ copy.openPlex }}
              </a>
              <button
                type="button"
                class="tool-btn"
                :aria-label="`${copy.connect} ${serviceName(slot)} ${slotLabel(slot)}`"
                :disabled="connectionBusy[slot]"
                @click="selectedService[slot] === 'stremio' ? connectStremioDevice(slot) : connectPlex(slot)"
              >
                <ExternalLink aria-hidden="true" />
                {{ connectionBusy[slot]
                  ? (selectedService[slot] === 'stremio' ? copy.waitingStremio : copy.waitingPlex)
                  : `${copy.connect} ${serviceName(slot)}` }}
              </button>
            </template>

            <component
              :is="selectedService[slot] === 'stremio' ? 'details' : 'div'"
              v-if="['nuvio', 'jellyfin', 'stremio'].includes(selectedService[slot])"
              :key="selectedService[slot]"
            >
              <summary v-if="selectedService[slot] === 'stremio'">{{ copy.passwordFallback }}</summary>
              <form class="tool-stack credential-form" @submit.prevent="selectedService[slot] === 'jellyfin' ? connectJellyfin(slot) : connectPasswordService(slot)">
                <template v-if="selectedService[slot] === 'jellyfin'">
                  <p class="tool-hint">{{ copy.jellyfinConnect }}</p>
                  <label class="bridge-field">
                    {{ copy.jellyfinServerUrl }}
                    <input
                      v-model="forms[slot].serverUrl"
                      class="tool-input"
                      type="url"
                      inputmode="url"
                      autocomplete="url"
                      placeholder="https://jellyfin.example.com"
                      :aria-label="`${slotLabel(slot)} ${copy.jellyfinServerUrl}`"
                      :disabled="connectionBusy[slot]"
                      required
                    />
                  </label>
                  <label class="bridge-field">
                    {{ copy.jellyfinUsername }}
                    <input
                      v-model="forms[slot].username"
                      class="tool-input"
                      type="text"
                      autocomplete="username"
                      :aria-label="`${slotLabel(slot)} Jellyfin ${copy.jellyfinUsername}`"
                      :disabled="connectionBusy[slot]"
                      required
                    />
                  </label>
                </template>
                <label v-else class="bridge-field">
                  {{ copy.email }}
                  <input
                    v-model="forms[slot].email"
                    class="tool-input"
                    type="email"
                    autocomplete="username"
                    placeholder="you@example.com"
                    :aria-label="`${slotLabel(slot)} ${serviceName(slot)} ${copy.email}`"
                    :disabled="connectionBusy[slot]"
                    required
                  />
                </label>
                <label class="bridge-field">
                  {{ copy.password }}
                  <input
                    v-model="forms[slot].password"
                    class="tool-input"
                    type="password"
                    autocomplete="current-password"
                    :aria-label="`${slotLabel(slot)} ${serviceName(slot)} ${copy.password}`"
                    :disabled="connectionBusy[slot]"
                    required
                  />
                </label>
                <button
                  type="submit"
                  class="tool-btn"
                  :aria-label="`${copy.connect} ${serviceName(slot)} ${slotLabel(slot)}`"
                  :disabled="connectionBusy[slot]"
                >
                  {{ connectionBusy[slot] ? copy.connecting : `${copy.connect} ${serviceName(slot)}` }}
                </button>
              </form>
            </component>
          </template>
        </section>
      </div>

      <p v-if="sameService" class="tool-hint"><strong>{{ routeName }}:</strong> {{ copy.sameService }}</p>
      <p v-if="connections.source && connections.destination && !endpointValidation.valid" class="bridge-error" role="alert">
        {{ endpointValidation.message }}
      </p>
      <p v-if="globalError && !syncViewOpen" class="bridge-error" role="alert">
        <CircleAlert :size="18" aria-hidden="true" /> {{ globalError }}
      </p>

      <fieldset class="scope-options">
        <legend>{{ copy.scopes }}</legend>
        <div class="scope-grid">
          <label v-for="scope in (['history', 'progress', 'library'] as const)" :key="scope">
            <input
              type="checkbox"
              :checked="effectiveScopes[scope]"
              :disabled="routeLocked || !routeScopeSupport[scope]"
              @change="toggleScope(scope)"
            />
            <span>
              <strong>{{ copy[scope] }}</strong>
              <span class="tool-hint">{{ routeScopeSupport[scope]
                ? copy[`${scope}Help` as keyof typeof copy]
                : `${copy.unsupported} ${serviceName('destination')}` }}</span>
            </span>
          </label>
          <label v-if="enableAddonMigration">
            <input
              v-model="addonMigrationSelected"
              type="checkbox"
              :disabled="routeLocked || !addonScopeSupported"
              @change="clearPreview"
            />
            <span><strong>{{ copy.addons }}</strong><span class="tool-hint">{{ copy.addonsHelp }}</span></span>
          </label>
        </div>
        <p v-if="enableAddonMigration" class="tool-hint addon-warning">{{ copy.addonPrivacy }}</p>
      </fieldset>

      <details
        v-if="remapperSupported"
        class="tool-panel matching"
        @toggle="($event.target as HTMLDetailsElement).open && checkRemapper()"
      >
        <summary>
          <ScanSearch :size="17" aria-hidden="true" />
          <span>{{ copy.matching }}</span>
          <span class="tool-hint">{{ useRemapper ? 'Remapper' : copy.standard }}</span>
          <ChevronDown :size="16" aria-hidden="true" />
        </summary>
        <div class="matching-body">
          <label>
            <input
              v-model="remapperSelected"
              type="checkbox"
              :disabled="routeLocked || remapperState !== 'ready'"
              @change="changeMatching"
            />
            <span>
              <strong>{{ copy.strict }}</strong>
              <span class="tool-hint">{{ copy.remapperHelp }}</span>
            </span>
          </label>
          <p v-if="remapperState === 'ready'" class="tool-hint">{{ copy.remapperPrivacy }}</p>
          <p v-else class="tool-hint" role="status">
            {{ remapperState === 'disabled' ? copy.remapperDisabled
              : remapperState === 'offline' ? copy.remapperOffline : copy.remapperChecking }}
            <button v-if="remapperState === 'offline'" type="button" class="tool-btn tool-btn--sm" @click="checkRemapper">
              {{ copy.remapperRetry }}
            </button>
          </p>
        </div>
      </details>

      <details class="tool-hint transfer-help">
        <summary>{{ copy.syncDetails }}</summary>
        <p>{{ copy.caveat }}</p>
      </details>

      <div class="tool-group bridge-actions">
        <span v-if="!connections.source || !connections.destination" class="tool-hint">{{ copy.missingConnections }}</span>
        <span v-else-if="!enabledMigrationScopeCount" class="tool-hint" role="status">{{ copy.missingScope }}</span>
        <span v-else-if="useRemapper && !canSync && !actionBusy" class="tool-hint" role="status">
          {{ remapperReview ? copy.noVerifiedChanges : copy.remapperPreview }}
        </span>
        <button v-if="preview || addonPreview" type="button" class="tool-btn tool-btn--quiet" :disabled="Boolean(actionBusy)" @click="clearPreview">
          {{ copy.reset }}
        </button>
        <button type="button" class="tool-btn" :disabled="!canPreview" @click="buildPreview">
          <LoaderCircle v-if="actionBusy === 'preview'" class="spinning" aria-hidden="true" />
          <Eye v-else aria-hidden="true" />
          {{ actionBusy === 'preview' ? copy.previewing : copy.preview }}
        </button>
        <button ref="syncAction" type="button" class="tool-btn tool-btn--primary" :disabled="!canSync" @click="runSync">
          {{ actionBusy === 'sync' ? copy.syncing : (migrationMode ? copy.sync : `${copy.sync}: ${routeName}`) }}
        </button>
      </div>

      <section v-if="preview || addonPreview" class="tool-panel tool-stack preview" :aria-label="copy.previewTitle">
        <div class="tool-group bridge-row">
          <component :is="sectionHeading" ref="previewHeading" tabindex="-1">{{ copy.previewTitle }}</component>
          <span v-if="remapperReview" class="tool-hint">{{ copy.remapperRevision }} {{ remapperReview.revision }}</span>
          <span class="tool-hint">{{ changeSummary(transferCount + (addonPreview?.additions.length || 0)) }}</span>
        </div>

        <template v-if="preview">
          <div class="bridge-stats">
            <div><strong>{{ preview.stats.source }}</strong><span>{{ copy.sourceItems }}</span></div>
            <div><strong>{{ preview.stats.add }}</strong><span>{{ copy.add }}</span></div>
            <div><strong>{{ preview.stats.update }}</strong><span>{{ copy.update }}</span></div>
            <div><strong>{{ preview.stats.alreadyPresent }}</strong><span>{{ copy.present }}</span></div>
            <div><strong>{{ preview.stats.remapped }}</strong><span>{{ copy.remapped }}</span></div>
            <div><strong>{{ skippedIssueCount }}</strong><span>{{ copy.skipped }}</span></div>
            <div><strong>{{ warningIssueCount }}</strong><span>{{ copy.warnings }}</span></div>
          </div>

          <div v-if="preview.rows.length" class="tool-group bridge-row">
            <select v-model="previewFilter" class="tool-input row-filter" :aria-label="copy.showRows" @change="previewPage = 1">
              <option value="all">{{ copy.allItems }}</option>
              <option value="changes">{{ copy.onlyChanges }}</option>
              <option value="skipped">{{ copy.skipped }}</option>
              <option value="present">{{ copy.present }}</option>
            </select>
            <div v-if="previewPages > 1" class="tool-group">
              <button type="button" class="tool-btn tool-btn--sm" :disabled="previewPage <= 1" @click="previewPage--">{{ copy.previous }}</button>
              <span class="tool-hint" role="status">{{ copy.page }} {{ previewPage }} / {{ previewPages }}</span>
              <button type="button" class="tool-btn tool-btn--sm" :disabled="previewPage >= previewPages" @click="previewPage++">{{ copy.next }}</button>
            </div>
          </div>
          <div
            v-if="previewRows.length"
            :key="`${previewFilter}-${previewPage}`"
            class="preview-scroll"
            role="region"
            :aria-label="`${copy.previewTitle} · ${copy.page} ${previewPage}`"
            tabindex="0"
          >
            <table role="table" class="preview-table" :aria-label="`${copy.previewTitle}: ${routeName}`">
              <thead>
                <tr>
                  <th scope="col">{{ copy.titleCol }}</th>
                  <th scope="col">{{ copy.scope }}</th>
                  <th scope="col">{{ copy.outcome }}</th>
                  <th scope="col">{{ copy.detail }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in previewRows" :key="row.id">
                  <th scope="row">
                    {{ row.title }}
                    <span v-if="row.episodeLabel" class="tool-hint">{{ row.episodeLabel }}</span>
                  </th>
                  <td class="tool-hint">{{ formatScope(row.scope) }}</td>
                  <td><span :class="['outcome', `outcome-${row.outcome}`]">{{ row.outcomeLabel }}</span></td>
                  <td>
                    <span v-if="row.detail !== row.outcomeLabel">{{ row.detail }}</span>
                    <details v-if="row.diagnostics.length" class="diagnostics">
                      <summary>{{ copy.troubleshooting }}</summary>
                      <dl>
                        <template v-for="diagnostic in row.diagnostics" :key="diagnostic.key">
                          <dt>{{ diagnosticLabel(diagnostic.key) }}</dt>
                          <dd>{{ diagnostic.value }}</dd>
                        </template>
                      </dl>
                    </details>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <p v-else-if="preview.rows.length" class="tool-hint" role="status">{{ copy.noMatches }}</p>
        </template>

        <template v-if="addonPreview">
          <h3>{{ copy.addonPreviewTitle }}</h3>
          <div class="bridge-stats">
            <div><strong>{{ addonPreview.sourceCount }}</strong><span>{{ copy.addonSource }}</span></div>
            <div><strong>{{ addonPreview.additions.length }}</strong><span>{{ copy.addonNew }}</span></div>
            <div><strong>{{ addonPreview.destinationCount }}</strong><span>{{ copy.addonKept }}</span></div>
            <div><strong>{{ addonPreview.skipped.length }}</strong><span>{{ copy.addonSkipped }}</span></div>
          </div>
          <ul v-if="addonPreview.additions.length" class="tool-group">
            <li v-for="(addon, index) in addonPreview.additions" :key="index" class="outcome outcome-add">{{ addon.name }}</li>
          </ul>
        </template>
        <p v-if="!transferCount && !addonPreview?.additions.length" class="tool-hint">{{ copy.noChanges }}</p>
      </section>

      <section v-if="syncResult" class="tool-panel tool-group">
        <CircleAlert v-if="syncHasWarnings" class="bridge-warning" :size="20" aria-hidden="true" />
        <CircleCheck v-else class="connected" :size="20" aria-hidden="true" />
        <div>
          <component :is="sectionHeading">{{ syncHasWarnings ? copy.resultWarnings : copy.result }}</component>
          <p class="tool-hint">{{ resultCounts }}</p>
        </div>
      </section>

      <section v-if="providerIssues.length || extraMigrationIssues.length" class="tool-panel tool-stack">
        <component :is="sectionHeading">{{ copy.providerNotes }}</component>
        <ul class="bridge-notes">
          <li v-for="({ issue, mediaLabel, previewRow }, index) in previewIssueDetails" :key="index">
            <strong v-if="mediaLabel">{{ mediaLabel }}</strong>
            <div class="tool-hint">{{ formatScope(issue.scope) }} · {{ issue.status }}</div>
            <p>{{ issue.reason }}</p>
            <details v-if="previewRow?.diagnostics.length" class="diagnostics">
              <summary>{{ copy.troubleshooting }}</summary>
              <dl>
                <template v-for="diagnostic in previewRow.diagnostics" :key="diagnostic.key">
                  <dt>{{ diagnosticLabel(diagnostic.key) }}</dt>
                  <dd>{{ diagnostic.value }}</dd>
                </template>
              </dl>
            </details>
          </li>
          <li v-for="(issue, index) in extraMigrationIssues" :key="`extra-${index}`">
            <strong v-if="issue.itemLabel">{{ issue.itemLabel }}</strong>
            <div class="tool-hint">{{ issue.label }} · {{ issue.status }}</div>
            <p>{{ issue.reason }}</p>
          </li>
        </ul>
      </section>

      <details v-if="activity.length" class="bridge-activity" :open="Boolean(actionBusy)">
        <summary>{{ copy.activity }} ({{ activity.length }})</summary>
        <button type="button" class="tool-btn tool-btn--sm activity-copy-button" @click="copyActivityLogs">
          <Copy aria-hidden="true" />
          <span aria-live="polite">{{ activityCopyStatus === 'copied' ? copy.activityCopied
            : activityCopyStatus === 'failed' ? copy.activityCopyFailed : copy.copyActivity }}</span>
        </button>
        <pre tabindex="0">{{ activity.join('\n') }}</pre>
      </details>
      <p class="sr-only" aria-live="polite">{{ statusMessage }}</p>
    </div>

    <Teleport to="body">
      <dialog
        v-if="syncViewOpen && activeEditor"
        ref="syncView"
        class="wiki-tool not-prose tool-panel sync-dialog"
        aria-labelledby="sync-run-title"
        @cancel.prevent="closeSyncView"
      >
        <div class="tool-stack">
          <div class="tool-group">
            <LoaderCircle v-if="actionBusy === 'sync'" class="spinning" aria-hidden="true" />
            <CircleX v-else-if="!syncResult" class="bridge-failure" aria-hidden="true" />
            <CircleAlert v-else-if="syncHasWarnings" class="bridge-warning" aria-hidden="true" />
            <CircleCheck v-else class="connected" aria-hidden="true" />
            <span class="tool-muted">{{ routeName }}</span>
          </div>

          <h2 id="sync-run-title" aria-live="polite">{{ statusMessage }}</h2>
          <template v-if="actionBusy === 'sync'">
            <p>{{ copy.keepOpen }}</p>
            <p class="tool-hint">{{ latestActivity }}</p>
          </template>
          <template v-else-if="syncResult">
            <p>{{ resultCounts }}</p>
            <section v-if="syncHasNotes" class="tool-stack">
              <div class="tool-group bridge-row">
                <h3>{{ copy.syncNotes }}</h3>
                <span class="tool-hint">{{ syncNoteCount }} {{ syncNoteCount === 1 ? copy.note : copy.notes }}</span>
              </div>
              <p class="tool-hint">{{ copy.syncNotesIntro }}</p>
              <ul class="bridge-notes">
                <li v-for="(issue, index) in finishedIssueGroups" :key="index">
                  <strong>{{ formatScope(issue.scope) }}<template v-if="issue.count > 1"> × {{ issue.count }}</template></strong>
                  <p>{{ issue.reason }}</p>
                  <p v-if="issue.mediaLabels.length" class="tool-hint">
                    {{ issue.mediaLabels.join(' · ') }}<template v-if="issue.count > issue.mediaLabels.length"> · +{{ issue.count - issue.mediaLabels.length }} {{ copy.moreAffected }}</template>
                  </p>
                </li>
                <li v-for="(issue, index) in extraMigrationIssues" :key="`extra-${index}`">
                  <strong>{{ issue.label }}</strong>
                  <p>{{ issue.reason }}</p>
                  <p v-if="issue.itemLabel" class="tool-hint">{{ issue.itemLabel }}</p>
                </li>
              </ul>
            </section>
            <div class="bridge-support">
              <p class="tool-hint">{{ copy.supportMessage }}</p>
              <div class="tool-group">
                <a class="tool-btn tool-btn--sm" href="https://github.com/haaihond/Nuvio-Wiki" target="_blank" rel="noopener noreferrer">
                  <Star aria-hidden="true" /> {{ copy.supportStarButton }}
                </a>
                <a class="tool-btn tool-btn--sm" href="https://ko-fi.com/haaihond" target="_blank" rel="noopener noreferrer">
                  <Coffee aria-hidden="true" /> {{ copy.supportButton }}
                </a>
              </div>
            </div>
          </template>
          <p v-else role="alert" class="bridge-failure">{{ globalError }}</p>

          <button v-if="actionBusy !== 'sync'" type="button" class="tool-btn tool-btn--primary" @click="closeSyncView">
            {{ copy.backToBridge }}
          </button>
        </div>
      </dialog>
    </Teleport>
  </div>
</template>
<style scoped>
.bridge {
  container: bridge / inline-size;
  --bridge-pad: clamp(16px, 3cqi, 24px);
}
.bridge-embedded { margin-block: 24px; }
.bridge strong { font-weight: 600; }
.bridge :is(h2, h5) { margin: 0; font-size: 18px; font-weight: 600; line-height: 1.35; letter-spacing: -0.02em; }
.bridge .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
.bridge :is(summary, .file-picker) { cursor: pointer; }
.bridge summary { color: var(--color-fd-primary); font-size: 13px; font-weight: 500; }
.bridge summary + * { margin-top: 10px; }
.bridge :is(ul, dl, dd), .sync-dialog ul { margin: 0; padding: 0; list-style: none; }
.bridge-toggle {
  display: flex;
  align-items: center;
  gap: 12px;
  padding-block: 16px;
  font-size: 16px;
  font-weight: 600;
}
.bridge-toggle svg:first-child { color: var(--color-fd-primary); }
.bridge-toggle svg:last-child { margin-inline-start: auto; }
.bridge-toggle[aria-expanded="true"] svg:last-child { transform: rotate(180deg); }
.bridge-privacy, .bridge-error { display: flex; align-items: start; gap: 8px; }
.bridge-privacy svg, .bridge-error svg { flex: none; margin-top: 2px; }
.bridge-privacy strong { color: var(--color-fd-foreground); }
.bridge-error, .bridge-failure { color: var(--tool-danger); }
.bridge-warning { color: var(--tool-warning); }
.connected { color: var(--tool-success); font-size: 13px; font-weight: 500; }
.bridge-row { justify-content: space-between; }

.bridge-route {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  padding: 0;
}
.endpoint { position: relative; gap: 12px; padding: var(--bridge-pad); }
.endpoint + .endpoint { border-inline-start: 1px solid var(--color-fd-border); }
.direction {
  position: absolute;
  inset-inline-start: 0;
  top: calc(var(--bridge-pad) + 32px);
  transform: translateX(-50%);
  padding: 5px;
  border: 1px solid var(--color-fd-border);
  border-radius: 50%;
  color: var(--color-fd-primary);
  background: var(--color-fd-card);
}
.service-icon { width: 22px; height: 22px; margin: 0; object-fit: contain; border-radius: 5px; }
.service-select { position: relative; }
.service-select :is(img, svg) { position: absolute; top: 50%; transform: translateY(-50%); pointer-events: none; }
.service-select img { inset-inline-start: 12px; }
.service-select svg { inset-inline-end: 12px; color: var(--color-fd-muted-foreground); }
.service-select select { appearance: none; padding-inline: 44px 36px; min-height: 44px; font-weight: 500; }
.archive { gap: 10px; padding-top: 12px; border-top: 1px solid var(--color-fd-border); }
.file-picker { position: relative; }
.file-picker input { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; }
.file-picker:focus-within { outline: 2px solid var(--color-fd-ring); outline-offset: 3px; }
.file-picker[aria-disabled="true"] { opacity: .6; }
.credential-form { gap: 12px; }
.bridge-field { display: grid; gap: 6px; font-weight: 500; }
.bridge-field .tool-input { font-weight: 400; }

.scope-options legend { margin-bottom: 12px; font-size: 16px; font-weight: 600; }
.scope-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}
.scope-grid:has(> :nth-child(4)) { grid-template-columns: repeat(4, minmax(0, 1fr)); }
.scope-grid label {
  display: flex;
  gap: 10px;
  align-items: start;
  border: 1px solid var(--color-fd-border);
  border-radius: 10px;
  background: var(--color-fd-card);
  padding: 12px;
}
.scope-grid label:has(:enabled) { cursor: pointer; }
.scope-grid label:has(:enabled):hover, .scope-grid label:has(:checked) {
  border-color: color-mix(in srgb, var(--color-fd-primary) 38%, var(--color-fd-border));
  background: var(--color-fd-accent);
}
.scope-grid label:has(:disabled) { color: var(--color-fd-muted-foreground); }
.scope-grid input { width: 16px; height: 16px; flex: none; margin: 3px 0 0; }
.scope-grid .tool-hint { display: block; margin-top: 2px; }
.addon-warning { margin-top: 12px; }
.matching { padding: 0; font-size: 14px; }
.matching summary, .matching label { display: flex; align-items: center; gap: 10px; cursor: pointer; }
.matching summary { padding: 12px; font-weight: 500; list-style: none; }
.matching summary::-webkit-details-marker { display: none; }
.matching summary svg, .matching input { flex: none; }
.matching summary svg:first-child { color: var(--color-fd-primary); }
.matching summary .tool-hint { margin-inline-start: auto; }
.matching[open] summary svg:last-child { transform: rotate(180deg); }
.matching-body { display: grid; gap: 10px; border-top: 1px solid var(--color-fd-border); padding: 12px; }
.matching label { align-items: start; }
.matching label:has(:disabled) { color: var(--color-fd-muted-foreground); cursor: default; }
.matching label span { display: block; }
.matching input { width: 16px; height: 16px; margin-block-start: 3px; }
.matching p { padding-inline-start: 26px; }
.matching:has(:checked) { border-color: color-mix(in srgb, var(--color-fd-primary) 40%, var(--color-fd-border)); }
.bridge-actions { justify-content: flex-end; border-top: 1px solid var(--color-fd-border); padding-top: 16px; }
.bridge-actions .tool-hint { margin-inline-end: auto; }

.preview :is(h2, h5) { scroll-margin-block-start: 10rem; }
.preview h3 { font-size: 15px; }
.bridge-stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(92px, 1fr)); gap: 12px; }
.bridge-stats div { display: grid; align-content: start; }
.bridge-stats span { color: var(--color-fd-muted-foreground); font-size: 13px; }
.bridge-stats strong { font-weight: 600; font-variant-numeric: tabular-nums; font-size: 18px; }
.row-filter { max-width: 13rem; }
.preview-scroll { max-height: min(60dvh, 36rem); overflow: auto; scrollbar-width: thin; }
.preview-table { border-collapse: collapse; table-layout: fixed; width: 100%; font-size: 13px; }
.preview-table :is(th, td) { text-align: start; padding: 12px 8px; vertical-align: top; }
.preview-table th { font-weight: 600; }
.preview-table th:first-child { padding-inline-start: 0; }
.preview-table thead th { position: sticky; top: 0; background: var(--color-fd-card); z-index: 1; }
.preview-table thead th:first-child { width: 24%; }
.preview-table thead th:nth-child(2) { width: 17%; }
.preview-table thead th:nth-child(3) { width: 18%; }
.preview-table th span { display: block; font-weight: 400; }
.preview-table tr { border-bottom: 1px solid var(--color-fd-border); }
.outcome {
  display: inline-block;
  padding: 3px 8px;
  border-radius: 6px;
  background: var(--color-fd-secondary);
  font-size: 12px;
  font-weight: 500;
}
.outcome-add, .outcome-update { color: var(--tool-success); }
.outcome-unresolved, .outcome-ambiguous { color: var(--tool-warning); }
.diagnostics { font-size: 13px; }
.preview-table span + .diagnostics, .bridge-notes .diagnostics { margin-top: 6px; }
.diagnostics dt { margin-top: 8px; font-weight: 600; }
.diagnostics dd { white-space: pre-wrap; color: var(--color-fd-muted-foreground); }
.bridge-notes li + li { margin-top: 12px; border-top: 1px solid var(--color-fd-border); padding-top: 12px; }
.bridge-activity pre {
  margin: 12px 0 0;
  padding: 16px;
  border-radius: 8px;
  max-height: 19rem;
  overflow: auto;
  white-space: pre-wrap;
  background: var(--color-fd-muted);
  font: 13px/1.6 var(--vp-font-family-mono);
}

.sync-dialog {
  width: min(36rem, calc(100vw - 32px));
  margin: auto;
  max-height: calc(100dvh - 32px);
  color: var(--color-fd-foreground);
  overscroll-behavior: contain;
  overflow-y: auto;
}
.sync-dialog::backdrop { background: rgb(0 0 0 / 55%); }
:global(html:has(.sync-dialog[open])) { overflow: hidden; }
.bridge-support { border-top: 1px solid var(--color-fd-border); padding-top: 16px; }
.bridge-support .tool-group { margin-top: 12px; }
@media (prefers-reduced-motion: no-preference) {
  .spinning { animation: spin 1s linear infinite; }
  @keyframes spin { to { transform: rotate(1turn); } }
}

@container bridge (max-width: 850px) {
  .scope-grid:has(> :nth-child(4)) { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@container bridge (max-width: 720px) {
  .preview-table, .preview-table tbody { display: block; }
  .preview-table thead { position: absolute; clip-path: inset(50%); width: 1px; height: 1px; overflow: hidden; }
  .preview-table tbody tr { display: grid; grid-template-columns: minmax(0, 1fr) fit-content(50%); gap: 6px 12px; padding: 12px 0; }
  .preview-table tbody :is(th, td) { padding: 0; width: auto; }
  .preview-table tbody td:nth-child(3) { grid-row: 1 / 3; grid-column: 2; justify-self: end; }
  .preview-table tbody td:last-child { grid-column: 1 / -1; }
  .bridge-actions .tool-hint { width: 100%; }
}
@container bridge (max-width: 610px) {
  .bridge-route, .scope-grid, .scope-grid:has(> :nth-child(4)) { grid-template-columns: minmax(0, 1fr); }
  .endpoint + .endpoint { border-inline-start: 0; border-top: 1px solid var(--color-fd-border); }
  .direction { inset-inline-start: 50%; top: 0; transform: translate(-50%, -50%) rotate(90deg); }
  .scope-grid label { padding: 10px 12px; }
  .bridge-actions .tool-btn { flex: auto; }
}
@container bridge (max-width: 470px) {
  .preview-table tbody th { grid-column: 1 / -1; }
  .preview-table tbody td:nth-child(3) { grid-row: 2; }
  .bridge-actions .tool-btn, .row-filter { width: 100%; max-width: none; }
}
</style>
