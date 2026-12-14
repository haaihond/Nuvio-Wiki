import { siteRoutes } from '../../../routes.mts'

export const areas = {
  install: 'Setup & sign-in',
  streams: 'Addons & sources',
  playback: 'Video & playback',
  tracks: 'Audio & subtitles',
  sync: 'Library & sync',
  connection: 'Connection & speed'
} as const

export type AreaId = keyof typeof areas
export type Guide = readonly [label: string, href: string]

const tvReleases = 'https://github.com/NuvioMedia/NuvioTVSmart/releases/latest'
const mobileReleases = 'https://github.com/NuvioMedia/NuvioMobile/releases/latest'
const desktopReleases = 'https://github.com/NuvioMedia/NuvioDesktop/releases/latest'

export const platforms = [
  { id: 'android-tv', label: 'Android TV', detail: 'Google TV & Fire TV', install: siteRoutes.androidTV, release: 'https://github.com/NuvioMedia/NuvioTV/releases/latest' },
  { id: 'android-mobile', label: 'Android mobile', detail: 'Phone or tablet', install: siteRoutes.androidMobile, release: mobileReleases },
  { id: 'ios', label: 'iPhone or iPad', detail: 'iOS & iPadOS', install: siteRoutes.ios, release: mobileReleases },
  { id: 'windows', label: 'Windows', detail: 'PC or laptop', install: siteRoutes.windows, release: desktopReleases },
  { id: 'tizen', label: 'Samsung TV', detail: 'Tizen', install: siteRoutes.tizen, release: tvReleases },
  { id: 'webos', label: 'LG TV', detail: 'webOS', install: siteRoutes.webos, release: tvReleases },
  { id: 'macos', label: 'macOS', detail: 'Apple silicon or Intel', install: siteRoutes.macos, release: desktopReleases },
  { id: 'linux', label: 'Linux', detail: 'Desktop packages', install: siteRoutes.linux, release: desktopReleases }
] as const

export type Platform = typeof platforms[number]
export type PlatformId = Platform['id']

export interface Issue {
  id: string
  area: AreaId
  label: string
  hint: string
  keywords: string
  start: (platform: Platform) => Check
}

export type Option = readonly [label: string, next: Check | Recommendation]

export interface Check {
  kind: 'check'
  id: string
  prompt: string
  hint: string
  options: readonly Option[]
}

export interface Recommendation {
  kind: 'fix'
  id: string
  title: string
  reason: string
  steps: readonly string[]
  guide: Guide
}

// Each option has exactly one destination. Questions can share subtrees (e.g.
// “no streams” and a direct Debrid diagnosis), but never rank unrelated guesses.
export function ask(id: string, prompt: string, hint: string, ...options: [Option, Option, ...Option[]]): Check {
  return { kind: 'check', id, prompt, hint, options }
}

export function fix(
  id: string, title: string, reason: string,
  steps: readonly [string, string, ...string[]], guide: Guide
): Recommendation {
  return { kind: 'fix', id, title, reason, steps, guide }
}

export function issue(
  area: AreaId, id: string, label: string, hint: string, keywords: string, start: Issue['start']
): Issue {
  return { area, id, label, hint, keywords, start }
}

export const helpGuide: Guide = ['What to include in a support request', siteRoutes.troubleshooting + '#_9-when-to-seek-further-help']
export const profileGuide: Guide = ['Profiles and inheritance', siteRoutes.profiles]

export const compareProfiles = fix('profile-mismatch', 'Check the active profile first',
  'Profiles can have different sources, trackers and watch histories, even on the same account.', [
    'Check the Nuvio account and profile name on each device. Switch to the profile you used originally.',
    'Reopen the same item. If only the sources differ, check whether this profile uses the primary profile’s addons or its own.'
  ], profileGuide)

export const networkGuide: Guide = ['Connection checks', siteRoutes.troubleshooting + '#_6-1-general-connectivity-problems']

export const localNetwork = fix('local-network', 'Get this device online first',
  'Other apps are affected too, so checking the connection is more useful than changing Nuvio settings.', [
    'Reconnect to the network. On public Wi-Fi, finish any sign-in screen in a browser.',
    'Check a different app again, then retry Nuvio. If other devices also fail, check the router or your internet provider.'
  ], networkGuide)

export const compareNetwork = fix('compare-network', 'Compare two connections',
  'A controlled test separates a device or service issue from a problem on one network.', [
    'Keep the device and profile the same. Try a trusted alternative connection, such as a hotspot if your data plan allows it.',
    'Repeat the same action once. If it only works on the second connection, check the original network’s DNS, VPN or filtering rules.'
  ], networkGuide)

export const deviceLimit = fix('device-resources', 'Give the app some headroom',
  'A nearly full device or heavy background apps can slow down menus as well as playback.', [
    'Close unused apps and check free space in system settings. Free space without deleting Nuvio’s data.',
    'Restart the device and open Nuvio by itself. Compare menu speed before and during playback.'
  ], ['App performance', siteRoutes.troubleshooting + '#_7-1-app-running-slowly-or-feeling-sluggish'])

export const sourceTest = fix('stream-file', 'Try another source for this title',
  'A single file, an expired link or one host can fail even when the rest of the setup works.', [
    'Open the source list manually and pick a different file for the same title or episode.',
    'If that works, keep the working source. If several sources fail, try a different title before changing player settings.'
  ], ['Playback checks', siteRoutes.troubleshooting + '#_1-playback-issues'])

export const sourceScope = fix('source-scope', 'Compare two titles before changing settings',
  'This test separates one missing release from a problem with the source itself.', [
    'Choose a different, previously working title of the same type. Compare a movie with a movie, or an episode with another episode.',
    'If only one fails, try another release or provider. If both fail, check that the source is enabled and supports that type of content.'
  ], ['How Nuvio requests sources', siteRoutes.addons + '#request-flow'])
