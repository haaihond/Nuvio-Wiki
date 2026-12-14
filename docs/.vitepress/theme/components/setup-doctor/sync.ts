import { siteRoutes } from '../../../routes.mts'
import { ask, fix, issue, compareProfiles, profileGuide, helpGuide, type Guide } from './core.ts'

const traktGuide: Guide = ['Connect Trakt', siteRoutes.trakt + '#connect-trakt']
const trackingGuide: Guide = ['Tracking and library sources', siteRoutes.metadataTracking + '#in-app-configuration']
const progressGuide: Guide = ['Watch progress checks', siteRoutes.troubleshooting + '#_3-2-watch-progress-not-saving']

const trackingSource = fix('tracking-source', 'Compare the saved position’s source',
  'Watch progress and Library Source can read from different places. A connected tracker can still receive history without supplying your resume point.', [
    'In the active profile, check the Watch progress source on both devices. Compare Nuvio Sync with the intended tracker, if you use one.',
    'Use the same source on both devices. Stop a partially watched title normally, refresh the second device and compare again.'
  ], trackingGuide)

const trackerAccount = fix('account-mismatch', 'Check the tracker account on this profile',
  'Two profiles can be signed in to Nuvio and still use different tracker accounts.', [
    'Check the connected tracker username on each device and compare it with the account on the tracker’s website.',
    'If they differ, reconnect the intended account on the affected profile only. Test a new change before importing any history.'
  ], profileGuide)

const traktAuth = fix('trakt-auth', 'Refresh Trakt on the affected profile',
  'Authorization can expire separately for each connected service.', [
    'Open Trakt in Settings or Integrations. If disconnected, select Connect Trakt. If already linked but authorization fails, disconnect just Trakt and reconnect.',
    'Confirm the account in the browser, return to Nuvio and check one newly watched item. Keep the authorization code private.'
  ], traktGuide)

const trakt = ask('trakt-state', 'What happens when you check Trakt?',
  'Open Trakt directly and compare its username with the one linked to your current Nuvio profile.',
  ['The service is unavailable', fix('trakt-outage', 'Wait for Trakt to recover',
    'Reauthorizing during a service problem can leave a working account disconnected.', [
      'Check whether Trakt loads in another browser or network. If it is unavailable there too, keep the current connection.',
      'After recovery, refresh Nuvio and compare a newly watched item before changing any sync settings.'
    ], ['Trakt troubleshooting', siteRoutes.trakt + '#troubleshooting'])],
  ['Different username or profile', trackerAccount],
  ['Disconnected or authorization failed', traktAuth],
  ['Connected, but progress or lists differ', ask('trakt-difference', 'Which part differs?',
    'Sending history to Trakt and reading a list or resume point from it are separate operations.',
    ['Continue Watching or resume time', trackingSource],
    ['Library or watchlist', librarySource()],
    ['New history is missing on Trakt', fix('trakt-history', 'Check what reaches Trakt',
      'A visible resume point in Nuvio does not confirm that a playback update reached Trakt.', [
        'Play part of a title in the built-in player and stop normally. Check the same profile’s tracker connection and playback reporting options.',
        'Check the item on Trakt after a refresh. If nothing arrives and Trakt is online, refresh the authorization for this profile.'
      ], ['What Trakt syncs', siteRoutes.trakt + '#what-syncs'])])],
  ['Not sure', trackerAccount])

const duration = fix('progress-threshold', 'Test a partially watched title',
  'A few seconds may not produce a saved position. A finished item may also leave Continue Watching.', [
    'Use Nuvio’s built-in player, watch a few minutes of a longer title, then stop normally before the end.',
    'Reopen the same episode in the same profile. Check Resume on the title itself before comparing another device.'
  ], progressGuide)

const localProgress = ask('progress-test', 'How did you leave the video?',
  'Use a partially watched title rather than a trailer or a finished episode.',
  ['I used an external player', fix('external-scrobble', 'Compare with Nuvio’s built-in player',
    'Some external players do not return a usable position when they close.', [
      'Open the same item in the internal player. Play a few minutes and stop normally.',
      'Reopen the item. If the position is now saved, use the internal player or a player that reports progress to your build.'
    ], progressGuide)],
  ['I only watched briefly or closed the app', duration],
  ['I stopped normally in the internal player', ask('progress-location', 'Is there a Resume option on the title itself?',
    'The Home row can hide items even when the position was saved.',
    ['Yes, just the row is missing', fix('continue-watching', 'Check Continue Watching visibility',
      'The title remembers your position. The Home row is a separate display setting.', [
        'Look for Continue Watching in the Home layout. Check display limits, hidden items and episode filters if offered.',
        'Compare a second partially watched title on the same profile before changing tracking settings.'
      ], ['Continue Watching settings', siteRoutes.uiCustomization + '#_4-continue-watching-up-next-behavior'])],
    ['No or not sure', trackingSource])],
  ['I haven’t tested this yet', duration])

const progress = ask('progress-scope', 'Where is your resume point missing?',
  'Compare the same title or episode on the device you watched it on first.',
  ['On the device I watched on', localProgress],
  ['Only on another device', ask('progress-profile', 'Are both devices using the same Nuvio account and profile?',
    'A guest session or another profile has separate history.',
    ['Yes', trackingSource],
    ['No or not sure', compareProfiles])],
  ['I haven’t checked yet', duration])

function librarySource() {
  return fix('library-source', 'Check which library you’re viewing',
    'A Nuvio library and a tracker’s watchlist are not automatically the same list.', [
      'Compare Library Source on both devices and check where the missing item was added. Watch progress is a separate setting.',
      'Open the matching list and refresh it. If you use a tracker, check the linked account and confirm the item appears on its website.'
    ], trackingGuide)
}

const library = ask('library-origin', 'Where did you save the missing item?',
  'Check the account and profile on both devices before changing sync settings.',
  ['In my Nuvio library', ask('library-profile', 'Are both devices on the same account and profile?',
    'Compare the signed-in profile name, not just the app icon.',
    ['Yes', librarySource()], ['No or not sure', compareProfiles])],
  ['On Trakt', trakt],
  ['On another tracker, such as Simkl or MDBList', fix('other-tracker', 'Check the selected tracker and list',
    'Connected services can provide different lists. Reconnecting Trakt won’t refresh a separate tracker.', [
      'Check that the item exists on the intended tracker and that its account is connected to this Nuvio profile.',
      'Select that service as the library source where supported and refresh. Reauthorize only the affected tracker if its session failed.'
    ], ['Supported trackers', siteRoutes.metadataTracking])],
  ['I’m not sure', librarySource()])

const profile = ask('profile-missing', 'What differs between your profiles?',
  'Some settings are local to the device even when the profiles belong to one account.',
  ['Sources or plugins', compareProfiles],
  ['Watch history or progress', progress],
  ['Only the app or player settings', fix('local-settings', 'Compare settings on the device itself',
    'Not every app preference follows a Nuvio profile across devices.', [
      'Check whether the setting is available on both builds. A TV, phone or desktop may use different playback controls.',
      'Set the preference directly on the affected device and reopen the same title to confirm it. Do not reset the profile to force a sync.'
    ], profileGuide)],
  ['The profile itself is missing', fix('profile-list', 'Verify the signed-in account',
    'The profile picker shows the profiles available to the current account.', [
      'Confirm the account on both devices and check whether you are in a guest session. Reopen the profile picker while online.',
      'If the profile still appears on one device only, note both versions and the last successful sync. Avoid creating a duplicate or removing the original.'
    ], helpGuide)])

export const syncIssues = [
  issue('sync', 'progress', 'Watch progress isn’t saving', 'Resume or Continue Watching is missing', 'history sync scrobble reset progress not saving between devices', () => progress),
  issue('sync', 'lists', 'Library or watchlist is stale', 'Items added elsewhere are missing', 'library lists not updating sync simkl mdblist trakt', () => library),
  issue('sync', 'trakt-sync', 'Trakt isn’t syncing', 'Authorization, history or tracker data', 'trakt sync not working progress ratings scrobbling resume lists', () => trakt),
  issue('sync', 'profiles', 'Profiles don’t match', 'Addons, preferences or history differ', 'profile missing another device inheritance settings', () => profile)
]
