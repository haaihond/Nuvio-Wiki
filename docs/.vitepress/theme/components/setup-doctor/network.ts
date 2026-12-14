import { siteRoutes } from '../../../routes.mts'
import { ask, fix, issue, compareNetwork, localNetwork, networkGuide, deviceLimit, sourceTest, type Platform } from './core.ts'

const filtering = fix('vpn-filter', 'Check the affected network’s rules',
  'A VPN, DNS filter or firewall can affect one service even while other websites work.', [
    'Compare the same action on a trusted second connection. Check your filter logs or VPN connection status without posting account details.',
    'If a rule blocks the intended host, review that specific rule with your network administrator. Leave unrelated protections in place.'
  ], ['VPN and connectivity checks', siteRoutes.troubleshooting + '#_6-2-vpn-conflicts'])

const connection = ask('other-apps-work', 'Can other apps go online on this device?',
  'Use a browser or another online app on the same device, not a second phone.',
  ['No, they fail too', localNetwork],
  ['Yes, only Nuvio fails', ask('alternate-network', 'Does Nuvio work on another connection?',
    'Try the same action on a second trusted network if available. A hotspot may use mobile data.',
    ['Yes, on another network', filtering],
    ['No, it fails on both', fix('service-check', 'Separate the app from its services',
      'The same failure on two networks makes a single Wi-Fi problem less likely.', [
        'Check service status for the affected host. A website check cannot confirm whether every login, addon or streaming endpoint works.',
        'If no incident is reported, restart the app and compare a different source. Note which screens or services still load and the exact error.'
      ], ['Service status', siteRoutes.status])],
    ['I haven’t tried another network', compareNetwork])],
  ['Not sure yet', compareNetwork])

const slow = ask('slow-scope', 'Where do you notice slow speeds?',
  'Compare an ordinary speed test on this device with playback from more than one host.',
  ['Other apps are slow too', compareNetwork],
  ['One stream host only', sourceTest],
  ['Several video hosts', ask('vpn-comparison', 'Did a change of network route make a difference?',
    'Use a comparison you’ve already made. You don’t need to disable security tools or sign up for a VPN.',
    ['Faster without my VPN', filtering],
    ['Faster with my VPN', fix('isp-routing', 'Compare routes to the same host',
      'A faster route can reflect congestion or server selection. It does not prove that the ISP is throttling you.', [
        'Compare the same source at the same time of day on connections you are allowed to use. Check your provider’s network policy.',
        'If only one route is slow, use a stable permitted connection or another host. Note the times and speeds if you contact your ISP.'
      ], ['Slow stream checks', siteRoutes.troubleshooting + '#_6-3-slow-stream-speeds'])],
    ['No difference or no VPN', fix('throughput', 'Compare bitrate with sustained speed',
      'The speed of the actual video host may be lower than a general speed test.', [
        'Compare a lower-bitrate file on the same connection. For an uneven Wi-Fi signal, try Ethernet or move closer to the router.',
        'If a smaller file plays smoothly, keep a sustainable quality limit. If every size is slow, compare a second host or network.'
      ], networkGuide)],
    ['I haven’t tested that', compareNetwork])],
  ['I haven’t compared hosts', sourceTest])

function sluggish(platform: Platform) {
  const tv = platform.id === 'android-tv'
  const android = tv || platform.id === 'android-mobile'
  return ask('slow-app', 'When does Nuvio feel slow?',
    'Compare moving around the menus with waiting for online content.',
    ['Even before playing a video', deviceLimit],
    ['Mainly during playback', tv
      ? fix('buffer-pressure', 'Return custom buffers to a safe baseline',
        'Large TV playback buffers can leave too little memory for the rest of the app.', [
          'If you changed Buffer & Network, note the current values. Restore its defaults or re-enable Managed Memory Budget where available.',
          'Replay the same file. If you never changed those settings, compare a lighter file and close unused apps instead.'
        ], ['Android TV buffer settings', siteRoutes.player + '#buffer-and-network'])
      : deviceLimit],
    ['Mostly when loading rows or searching', compareNetwork],
    ['After an update or not sure', fix('slow-after-update', 'Test a clean restart',
      'A restart helps distinguish a temporary slowdown from a persistent resource problem.', [
        'Close the app fully and restart the device.' + (android ? ' In the system app settings, clear only Nuvio’s cache if needed. Leave app data intact.' : ''),
        'Compare the same screen before and after playing a video. Check free space and note any repeated freezes.'
      ], ['App performance', siteRoutes.troubleshooting + '#_7-1-app-running-slowly-or-feeling-sluggish'])])
}

export const networkIssues = [
  issue('connection', 'nothing-loads', 'Nothing loads', 'The app can’t reach online services', 'offline internet connection failed network dns firewall vpn down timeout', () => connection),
  issue('connection', 'slow-streams', 'Streams are consistently slow', 'Speed, host or VPN differences', 'speed wifi vpn ethernet bandwidth network speedtest isp', () => slow),
  issue('connection', 'sluggish-app', 'The app feels sluggish', 'Slow menus, navigation or high memory use', 'slow performance menus lag memory cache low storage', sluggish)
]
