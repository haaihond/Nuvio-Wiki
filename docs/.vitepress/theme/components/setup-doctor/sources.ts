import { siteRoutes } from '../../../routes.mts'
import { ask, fix, issue, compareNetwork, compareProfiles, sourceScope, type Guide, type Platform } from './core.ts'
import { installation } from './install.ts'

const addGuide: Guide = ['Install an addon', siteRoutes.addons + '#installing-an-addon']
const manageGuide: Guide = ['Manage installed addons', siteRoutes.addons + '#managing-installed-addons']
const pluginGuide: Guide = ['Plugin setup', siteRoutes.plugins + '#installing-a-plugin']
const nativeGuide: Guide = ['Connected Services settings', siteRoutes.debrid + '#step-2-linking-an-account-initial-toggles']
const providerGuide: Guide = ['Provider account checks', siteRoutes.troubleshooting + '#_5-2-subscription-expired-or-unrecognized']

function addonMenu(platform: Platform) {
  if (platform.id === 'android-tv') return 'Open Addons in the sidebar.'
  if (platform.id === 'android-mobile' || platform.id === 'ios') return 'Look for Addons under Content & Discovery in Settings.'
  return 'Open the Addons menu on the affected device.'
}

function enableStreamSource(platform: Platform) {
  return fix('addon-disabled', 'Enable a source that supplies streams',
    'Catalogs list titles and metadata fills in the details. Neither guarantees a playable link.', [
      addonMenu(platform) + ' In this profile, check for a source that provides streams for movies or series, as needed.',
      'Enable a trusted stream addon. To add one, use Install from URL with its private manifest link. You can also connect your own media library.',
      'Reopen a title you have access to and look for the source by name. A direct video link does not require Debrid.'
    ], addGuide)
}

const setupCatalog = fix('catalog-source', 'Add a catalog to this profile',
  'Home needs a catalog or connected library to show rows of titles.', [
    'Check the active profile. Connect your media library or install an addon that provides catalogs for the titles you want to browse.',
    'Enable at least one row in the home layout. Reopen Home, then open a title to check its details.'
  ], ['Catalog and metadata addons', siteRoutes.addons + '#metadata-addons'])

const metadata = fix('metadata-source', 'Check the source of the title details',
  'A poster can appear in a catalog even when no addon supplies details for that title ID.', [
    'Try a second title of the same type. Check for an enabled metadata addon that recognizes that catalog’s IDs and supports movies or series as needed.',
    'Move that metadata source above competing ones if the app allows it. Refresh and check the same episode list again.'
  ], ['Metadata addons', siteRoutes.addons + '#metadata-addons'])

const personalLibrary = fix('personal-server', 'Check access to the original library',
  'A connected server supplies its own media. Changing a scraper or Debrid account will not restore access to it.', [
    'Open the same item on the server’s own app with the same account. Verify that the server is online and the library is shared with that user.',
    'In Nuvio, check the selected server, library and profile. Retry on the server’s home network before testing remote access.'
  ], ['Connection checks', siteRoutes.troubleshooting + '#_6-1-general-connectivity-problems'])

const catalog = ask('catalog-view', 'What’s missing when you browse?',
  'Compare Home and Search in the same profile.',
  ['All rows and search results', setupCatalog],
  ['Only some rows on Home', fix('hidden-rows', 'Check which rows are visible',
    'If Search can find the titles, the catalog may just be hidden from Home.', [
      'Open the Home layout or catalog settings and look for hidden rows. Enable one of the missing catalogs.',
      'If the row is absent from the settings too, check the active profile and whether its catalog addon is enabled.'
    ], ['Home screen layout', siteRoutes.uiCustomization + '#_2-home-screen-layout-structures'])],
  ['Details, artwork or episodes', metadata],
  ['My own media server', personalLibrary],
  ['Everything changed after switching profiles', compareProfiles])

const refreshManifest = fix('debrid-session', 'Update the addon’s private configuration',
  'This addon resolves links itself, so changing Connected Services in Nuvio won’t update its credentials.', [
    'Sign in to your provider directly and check which credential the addon expects. Update it only in the trusted addon’s configuration.',
    'Save the configuration. If it creates a new install link, replace the old manifest in the affected profile and test one title. Keep both links private.'
  ], ['Addon-managed Debrid checks', siteRoutes.troubleshooting + '#_5-1-debrid-not-connecting-debrid-integration-only'])

const providerAccess = fix('debrid-subscription', 'Verify provider access before reconnecting',
  'Expired access, a usage limit or a provider incident can stop resolution even with the right settings.', [
    'Check the account and service status on the provider’s own website. Confirm the plan is active and review any quota or connection warnings.',
    'Once the account works there, retry one cached item. Reconnect only where you linked the account if authorization still fails.'
  ], providerGuide)

const cacheAccess = fix('debrid-cache', 'Compare a known cached file',
  'A result in the list does not guarantee that the provider can deliver that specific file.', [
    'Check the provider’s cache or cloud library for the exact file and confirm it is ready, not pending or missing.',
    'Try another cached file. If neither works, check the active account and limits before changing filters or credentials.'
  ], ['Cached content checks', siteRoutes.troubleshooting + '#_5-3-downloaded-or-cached-content-not-playing'])

const filters = fix('addon-config', 'Test one source without restrictive filters',
  'A result can be hidden by language, size, quality or source rules even if the request succeeds.', [
    'Note the current filters. In the affected addon or Nuvio’s result settings, relax one required or excluded rule at a time.',
    'Open the manual source list and compare the same title. If the list stays empty, check whether this source supports the title type and ID.'
  ], ['How stream requests work', siteRoutes.addons + '#request-flow'])

const keyless = fix('native-debrid-p2p', 'Check whether your addon sends raw hashes',
  'Nuvio needs a torrent hash to resolve. A scraper that already returns a direct link has done that work itself.', [
    'For native resolution, use a P2P-capable scraper that returns raw hashes without a Debrid key. Check that the host allows P2P output.',
    'Install the saved configuration privately and compare a known cached result. Keep an existing addon-managed setup separate.'
  ], ['Configure a keyless source', siteRoutes.addons + '#configuring-addons-for-p2p-nuvio-debrid-integration'])

const native = ask('native-status', 'What does Connected Services show?',
  'Check Settings → Integrations on the affected profile. TorBox and Premiumize are native options.',
  ['Not connected or link resolution is off', fix('native-debrid-connection', 'Turn on “Resolve playable links”',
    'Cloud library lets you browse saved files. Link resolution is a separate switch.', [
      'Connect the intended TorBox or Premiumize account in Connected Services. Approve only your own device.',
      'Turn on “Resolve playable links”. If both accounts are linked, check “Resolve with”, then retry a known cached result.'
    ], nativeGuide)],
  ['Connected, with Resolve playable links on', ask('native-results', 'What does your source return?',
    'Check the source configuration, not just the provider badge in the player.',
    ['Raw P2P results, but this file is missing', cacheAccess],
    ['Raw P2P results, but all are hidden', fix('native-filters', 'Review the native result filters',
      'A strict rule can hide every result even with an active account.', [
        'In Connected Services, check the selected provider and open Result Management. Note the existing size and quality rules.',
        'Relax one required or excluded rule, then compare the same title. Restore any rule that made no difference.'
      ], ['Result management', siteRoutes.debrid + '#step-5-granular-result-management'])],
    ['Files are listed but none will play', fix('native-playback', 'Test one ready file at the provider',
      'Being connected does not mean the selected provider can serve the file right now.', [
        'Check Resolve with in Connected Services. Confirm the selected account can open a ready, cached file on the provider’s website.',
        'Retry that file in Nuvio from a fresh manual selection. If only Nuvio fails, check the exact authorization or player error before reconnecting.'
      ], nativeGuide)],
    ['Already resolved links or no raw hashes', keyless],
    ['Not sure what the source sends', keyless])],
  ['Account, quota or rate-limit error', ask('provider-limit', 'Which warning do you see?',
    'Distinguish a request limit from an expired plan.',
    ['Too many requests or HTTP 429', fix('preparation-limit', 'Reduce background link preparation',
      'Preparing multiple links can use requests before playback starts.', [
        'Wait for the provider’s retry window. Avoid repeatedly reopening the title while the limit applies.',
        'In Link Preparation, reduce the number of links or turn off preparation temporarily. Compare one title after the limit clears.'
      ], ['Link preparation settings', siteRoutes.debrid + '#step-4-optimizing-link-preparation-performance'])],
    ['Expired access, quota or not sure', providerAccess])],
  ['My provider is missing or I’m not sure', fix('native-debrid-readiness', 'Identify where your provider is linked',
    'Nuvio’s native provider list and an addon’s provider list are different.', [
      'In Connected Services, look for a connected TorBox or Premiumize account. If present, check Resolve playable links and the selected provider.',
      'If you configured your provider inside an addon instead, check it there. A missing native toggle does not mean that addon is broken.'
    ], nativeGuide)])

const addonDebrid = ask('addon-account', 'What changed for this addon?',
  'Use this path when you gave the addon your provider details, rather than linking it in Nuvio.',
  ['API key, password or addon configuration', refreshManifest],
  ['Subscription, quota or account warning', providerAccess],
  ['Just one cached item fails', cacheAccess],
  ['Only fails on one network or VPN', compareNetwork],
  ['Nothing obvious or not sure', ask('provider-check', 'Does your provider account work on its website?',
    'Check the plan and any service notices. Do not enter a key or password here.',
    ['Yes, but no results appear', filters],
    ['Yes, but links fail to play', cacheAccess],
    ['No or not checked yet', providerAccess])])

function plugins(platform: Platform) {
  const support = platform.id === 'webos' ? 'Plugin execution needs webOS 5 or later.'
    : platform.id === 'tizen' ? 'Tizen 3 does not support plugins. Later versions depend on the TV runtime and packaged service.'
    : platform.id === 'android-tv' ? 'If you use Essential mode, check Advanced mode. Store builds can omit plugin support.'
    : platform.id === 'ios' || platform.id === 'android-mobile' ? 'Store builds can omit plugins even when the full build supports them.'
    : 'Check the feature list for your installed build.'
  return ask('plugin-state', 'Where does plugin setup stop?',
    'A plugin repository belongs in Plugins, not Addons, even if both URLs end in manifest.json.',
    ['I can’t find Plugins', fix('plugin-build', 'Check plugin support in this build', support, [
      'Compare your release, installation channel and OS with the official feature notes. A missing menu is not evidence of a bad repository.',
      'If plugins aren’t available, use a compatible stream addon or personal library instead.'
    ], ['Official releases for this device', platform.release])],
    ['Repository rejected or in Addons', fix('plugin-repository', 'Use the Plugins section',
      'A plugin runs provider code on your device. It is not a standard remote addon.', [
        'Confirm the publisher is trusted and the repository supports your version. Use its repository link, not a setup page.',
        'Open Plugins → Add Repository if available, then refresh it. Verify the provider list before enabling anything.'
      ], pluginGuide)],
    ['Repository added but no results', fix('plugin-provider', 'Enable an individual provider',
      'Adding a repository does not necessarily enable its providers.', [
        'Check the global plugin switch, the repository and an individual provider that supports this media type.',
        'Try a known title. If only one provider fails, check its compatibility or availability instead of reinstalling Nuvio.'
      ], ['Plugin provider settings', siteRoutes.plugins + '#plugin-provider-settings'])],
    ['Not sure which link I have', identifyManifest])
}

const identifyManifest = fix('manifest-address', 'Identify the install link',
  'A configuration page, a stream addon and a plugin repository can use similar-looking URLs.', [
    'Use the publisher’s Copy install link action. For an addon, prefer the complete HTTPS manifest URL without extra spaces or punctuation.',
    'Use Addons for a remote addon and Plugins for a trusted plugin repository. Never paste a private manifest into a public URL checker or support post.'
  ], ['Addons vs. plugins', siteRoutes.addons + '#addons-vs-plugins'])

const addonAuth = fix('addon-auth', 'Refresh the private install link',
  'A saved configuration may have expired or changed.', [
    'Open the trusted addon’s own settings. Check the saved configuration and sign in there if required.',
    'Copy its current install URL into Addons. Keep the link private and verify the source appears under the expected profile.'
  ], addGuide)

const manifest = ask('manifest-type', 'Which link are you adding?',
  'Check the source of the link without sharing the address.',
  ['Addon install link', ask('manifest-response', 'What happens when the addon loads?',
    'A manifest describes the addon in JSON. A sign-in page or configuration form is not a manifest.',
    ['Timeout or server error', fix('addon-server', 'Check the addon host separately',
      'A host outage or network restriction can stop the manifest from loading.', [
        'Check the host’s public status without sharing the full URL. Try another working addon on the same connection.',
        'If only this host fails, wait for recovery or compare a trusted second connection. Keep your existing configuration.'
      ], ['Addon and service status', siteRoutes.status])],
    ['Unauthorized or expired configuration', addonAuth],
    ['A web page, another error or not sure', identifyManifest])],
  ['Plugin repository', fix('plugin-location', 'Install the repository under Plugins',
    'Nuvio reads a plugin repository differently from an addon manifest.', [
      'Check whether your build has a Plugins section. Only use a trusted repository, since it can run code locally.',
      'Choose Add Repository there, then enable a compatible provider. If Plugins is unavailable, use a standard addon instead.'
    ], pluginGuide)],
  ['Configuration page or not sure', identifyManifest])

const addonMissing = ask('profile-source', 'Are you on the original Nuvio profile?',
  'Check the profile name and whether it uses the primary profile’s addons.',
  ['No or not sure', compareProfiles],
  ['Yes, but an addon is disabled', fix('addon-restore-toggle', 'Re-enable the existing addon',
    'A disabled addon can stay installed while disappearing from results.', [
      'Enable the existing entry in Addons and refresh the list. Check any allowed-source filters in playback settings.',
      'Open a title supported by that addon. Avoid adding a duplicate if the existing entry works.'
    ], manageGuide)],
  ['Yes, the entries really are missing', fix('lost-addon-config', 'Restore the missing entries privately',
    'An update or reset can leave this device without its previous sources.', [
      'Check another signed-in device or your account dashboard for the original profile before making changes.',
      'If the entries are missing there too, use saved private install URLs or generate fresh ones with the trusted provider. Restore and test one at a time.'
    ], addGuide)])

const addonSlow = ask('slow-scope', 'Which sources are slow to respond?',
  'Count the wait for the results list, not the time it takes a video to start.',
  ['One hosted addon', fix('addon-host-load', 'Isolate the slow addon',
    'Other addons responding quickly points to this host or its upstream providers.', [
      'Compare the same title with that addon temporarily disabled. Turn it back on after the test.',
      'If the wait returns, check the host’s status or retry later. Avoid increasing the timeout for every source.'
    ], ['Addon response times', siteRoutes.troubleshooting + '#_4-3-addon-loads-slowly'])],
  ['My self-hosted addon', fix('self-hosted', 'Compare the host and its upstream requests',
    'A fast manifest does not mean the underlying stream queries finish quickly.', [
      'Check the server’s CPU, memory and provider response times during one search. Keep URLs, tokens and logs private.',
      'Compare one enabled provider at a time and restore the original settings after testing.'
    ], ['Slow addon checks', siteRoutes.troubleshooting + '#_4-3-addon-loads-slowly'])],
  ['All sources or not sure', compareNetwork])

const usenet = ask('usenet-stage', 'What do you see under Integrations → Usenet?',
  'Built-in Usenet is available only in some builds. Addon-provided results use the addon’s own setup.',
  ['No Usenet menu', fix('usenet-build', 'Check whether this build has built-in Usenet',
    'Not every platform or release includes the native client.', [
      'Compare your installed version with the official release notes. Do not enter NNTP credentials into unrelated addon settings.',
      'If your results come from a separate addon, check its configuration instead. The native guide only applies when the Usenet menu exists.'
    ], ['How built-in Usenet works', siteRoutes.usenet])],
  ['Search is empty or the indexer fails', fix('usenet-indexer', 'Check the search indexer',
    'The Newznab indexer finds results. Your NNTP provider retrieves the articles.', [
      'Enable Usenet and Search built-in indexers in the active profile. Check that a Newznab indexer is enabled.',
      'Verify its URL, API path (often /api) and indexer key privately. Test the indexer if available, then compare another title without restrictive filters.'
    ], ['Configure an indexer', siteRoutes.usenet + '#step-3-configure-your-indexer'])],
  ['Provider fails or nothing plays', fix('usenet-provider', 'Verify the NNTP connection',
    'An indexer can return results even if the provider cannot retrieve them.', [
      'Check the saved provider on this device and profile. Match the news server hostname, encrypted port, username and password to the provider’s documentation.',
      'Pause other downloads and check the account’s connection limit. Test the provider if offered. Skip full connection tuning on metered plans, as it can use several GB.'
    ], ['NNTP provider setup', siteRoutes.usenet + '#step-2-add-your-provider-credentials'])],
  ['Only one release fails', fix('usenet-articles', 'Compare another Usenet release',
    'An indexer entry may still exist after some of its articles become unavailable.', [
      'Try a different release for the same title. If it works, keep the current provider settings.',
      'If several fail, check the NNTP account and provider status. An indexer key alone cannot retrieve articles.'
    ], ['Usenet availability and retention', siteRoutes.usenet])])

const oneTitle = fix('title-availability', 'Check the exact title or episode',
  'Other titles work, so there’s no reason to reset the app or replace every source.', [
    'Confirm the year, season and episode. For specials or alternate cuts, compare the episode numbering used by the catalog and the source.',
    'Try the same title from a different catalog or another enabled source. If none have it, that release may not be available yet.'
  ], ['How Nuvio requests sources', siteRoutes.addons + '#request-flow'])

const sourceError = ask('source-error', 'What does the source list say?',
  'An unsupported title type and a failed request need different checks.',
  ['No addon supports movies or series', fix('source-type', 'Match the addon to the title type',
    'An installed addon may offer streams for movies but not series, or only recognize certain title IDs.', [
      'Check which enabled addons provide streams for the affected type. Open a movie and an episode to compare.',
      'If only one catalog fails, try the same title from another catalog. If the type is unsupported, use a compatible source for this profile.'
    ], ['Addon capabilities', siteRoutes.addons + '#the-manifest'])],
  ['An addon times out or fails to respond', addonSlow],
  ['Authorization failed or configuration expired', addonAuth],
  ['No results or not sure', filters])

function streams(platform: Platform) {
  const addonMode = ask('resolver', 'Where do your playable links come from?',
    'Choose the setup you actually use. A Debrid service is optional.',
    ['In Nuvio’s Connected Services', native],
    ['Inside an addon with my Debrid account', addonDebrid],
    ['Direct links or no Debrid', filters],
    ['No streaming source is enabled', enableStreamSource(platform)],
    ['Not sure', fix('source-check', 'Check what this source provides',
      'An installed addon may only provide catalogs, metadata or subtitles.', [
        addonMenu(platform) + ' Check for an enabled source that supplies streams for this type of title.',
        'If you use a provider account, check whether it is linked under Connected Services or configured inside the addon. Troubleshoot only that route.'
      ], ['Addon capabilities', siteRoutes.addons + '#the-manifest'])])
  return ask('source-scope', 'Do other titles show playable sources?',
    'Try another movie or episode you know has worked, using the same profile.',
    ['Yes, only this title is empty', oneTitle],
    ['No, several titles are empty', ask('source-kind', 'How do you normally get streams?',
      'Choose the source you expected to see for these titles.',
      ['Streaming addon or Debrid', addonMode],
      ['Plugin repository', plugins(platform)],
      ['Built-in Usenet', usenet],
      ['My own media server', personalLibrary],
      ['An addon disappeared or is disabled', addonMissing],
      ['No source yet or not sure', enableStreamSource(platform)])],
    ['I see an addon error instead', sourceError],
    ['I haven’t added a source yet', enableStreamSource(platform)],
    ['I haven’t compared titles', sourceScope])
}

function firstRun(platform: Platform) {
  return ask('setup-stage', 'How far along are you?',
    'Start with the first thing you can’t do on this device.',
    ['I still need to install Nuvio', installation(platform)],
    ['It opens, but Home is empty', fix('first-catalog', 'Set up your first catalog',
      'A catalog fills Home with titles. A streaming source provides the playable files.', [
        'Open the Quick Start guide to add a source and a compatible catalog, or connect a library you already use.',
        'Return to the same profile in Nuvio. Open a title from Home, check that it has details, then look for a playable source.'
      ], ['Quick Start: add your first addon', siteRoutes.quickStart + '#_2-add-your-first-addon'])],
    ['I see titles, but no details or episodes', metadata],
    ['I see details, but no streams', streams(platform)],
    ['I can play a video', fix('first-play', 'Check that you can resume',
      'Your source already works. Now test the profile you plan to use.', [
        'Play part of a title in the built-in player, stop normally and reopen it to check the saved position.',
        'For another device, sign in with the same account and profile. Connecting a tracker such as Trakt is optional.'
      ], ['Optional integrations', siteRoutes.quickStart + '#_3-connect-features-integrations-optional'])])
}

export const sourceIssues = [
  issue('install', 'first-setup', 'Set up Nuvio for the first time', 'From installation to your first video', 'new user quick start beginner help getting started', firstRun),
  issue('streams', 'no-streams', 'No streams found', 'A title opens but the source list is empty', 'no results nothing to watch playable links missing not loading no addon supports movies series empty sources available', streams),
  issue('streams', 'catalog', 'Home or title details are empty', 'Missing catalogs, posters, episodes or search results', 'blank metadata missing artwork library plex jellyfin server', () => catalog),
  issue('streams', 'manifest-error', 'I can’t add an addon', 'Manifest URL, authorization or server errors', 'link invalid json install error failed addon stremio', () => manifest),
  issue('streams', 'addons-missing', 'Addons disappeared', 'Missing sources after an update or profile change', 'gone reset lost missing reinstall', () => addonMissing),
  issue('streams', 'plugins', 'Plugins don’t work', 'Missing menu, rejected repository or empty provider', 'plugin scraper install not working', plugins),
  issue('streams', 'native-debrid-error', 'Debrid linked in Nuvio fails', 'TorBox or Premiumize in Connected Services', 'native debrid cloud cache resolve hash p2p 429', () => native),
  issue('streams', 'addon-debrid-error', 'Debrid linked in an addon fails', 'The addon holds your provider credentials', 'real debrid rd torbox premiumize alldebrid account api key cached aiostreams', () => addonDebrid),
  issue('streams', 'usenet', 'Built-in Usenet doesn’t work', 'Missing menu, provider or indexer problems', 'newznab nntp nzb search', () => usenet),
  issue('streams', 'addon-slow', 'The source list loads slowly', 'Waiting for an addon before playback', 'slow addon results timeout host', () => addonSlow)
]
