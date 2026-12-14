import { siteRoutes } from '../../../routes.mts'
import { ask, fix, issue, helpGuide, localNetwork, compareNetwork, deviceLimit, type Guide, type Platform } from './core.ts'

const packageAdvice = {
  'android-tv': 'For Android TV, Google TV or Fire OS, use the Nuvio TV APK. The universal build avoids choosing a CPU type. Vega OS Fire TV devices cannot run this APK.',
  'android-mobile': 'Choose the Nuvio Mobile APK for your phone or tablet’s CPU, not the TV APK. If unsure, check the device specifications first.',
  ios: 'For sideloading, choose the IPA from the official NuvioMobile release. An Android APK will not install on iOS.',
  tizen: 'For Tizen 3 or newer, run the Nuvio TV Installer on your phone or computer and choose Samsung. The TV uses a signed .wgt package, not an APK.',
  webos: 'For webOS 3 or newer, run the Nuvio TV Installer on your phone or computer and choose LG. A manual TV install uses an .ipk package, not an APK.',
  windows: 'Check System type under Settings → System → About. The Windows release is an x64 MSI. It won’t run on 32-bit Windows.',
  macos: 'Check About This Mac. Choose the arm64 DMG for Apple silicon or x86_64 for Intel, then copy Nuvio into Applications.',
  linux: 'The Linux packages are for x86_64. Choose DEB for Debian/Ubuntu, RPM for Fedora, or a compatible Flatpak bundle or AppImage.'
}

function installation(platform: Platform) {
  return fix('platform-install', 'Get the right ' + platform.label + ' build',
    'Nuvio publishes different packages for each device.', [
      packageAdvice[platform.id],
      'Use the official release below. Check its system requirements and install over an existing copy only if the release channel matches.'
    ], [platform.label + ' installation guide', platform.install])
}

function officialRelease(platform: Platform): Guide {
  return ['Official ' + platform.label + ' releases', platform.release]
}

const storeInstall = fix('store-install', 'Check the original store listing',
  'Store and standalone builds can have different update channels and features.', [
    'Open the store account that installed Nuvio and check for a compatible update. Availability can vary by device and region.',
    'If no update appears, compare your installed version with the official releases. Keep your existing copy and local settings until you know which migration path applies.'
  ], ['Official download sources', siteRoutes.officialLinks + '#downloads'])

function installationError(platform: Platform) {
  return fix('install-report', 'Identify the exact installer error',
    'The next step depends on the message from the installer, not just the fact that setup failed.', [
      'Confirm the release matches your OS and processor. Close Nuvio and retry once with enough free space.',
      'If it fails again, note the exact error, OS version, package filename and installed version. Keep your data intact while you check the release notes.'
    ], officialRelease(platform))
}

function securityWarning(platform: Platform) {
  return fix('verify-package', 'Verify the installer before opening it',
    'A security warning alone cannot tell you whether the download is safe.', [
      'Stop the installation. Compare the source, filename and any published checksum with the official release.',
      'If the warning remains or the publisher is unexpected, leave the protection in place and ask the maintainer or your device administrator.'
    ], officialRelease(platform))
}

function androidInstall(platform: Platform) {
  const tv = platform.id === 'android-tv'
  const apk = ask('apk-message', 'What does the installer report?',
    'Check the full message before you remove an existing copy.',
    ['Wrong package or incompatible device', installation(platform)],
    ['Not enough storage', deviceLimit],
    ['Install unknown apps is off', fix('unknown-sources', 'Check permission for the installer',
      'Android grants this permission to the app that opens the APK.', [
        'Verify the APK against the official release first. If you trust it, open Install unknown apps for the browser or file manager that opens it.' + (tv ? ' On Fire OS, look in Developer Options.' : ''),
        'Allow that source only for the installation, then switch the permission back off.'
      ], [platform.label + ' installation', platform.install])],
    ['Package or signature conflict', fix('signature-conflict', 'Match the existing app’s update channel',
      'Android can reject an update if its signature differs from the installed copy.', [
        'Find out where the current copy came from. Retry with an update from that same publisher and channel.',
        'Do not uninstall as a first step. Removing the app can erase local settings. Back up your setup privately before considering a clean install.'
      ], officialRelease(platform))],
    ['Security warning or blocked download', securityWarning(platform)],
    ['Just “App not installed” or not sure', installationError(platform)])
  return ask('android-channel', 'Where did you get the app?',
    tv ? 'For an Android-based Fire TV stick, choose the APK route. A TV’s built-in system may use a different app.' : 'The download source determines how you can install or update Nuvio.',
    ['APK file', apk],
    ['App store', storeInstall],
    ['Not sure which version I need', installation(platform)])
}

const iosSigning = fix('ios-signing', 'Refresh the sideloaded app’s signature',
  'A sideloaded copy can stop opening when its signing period ends.', [
    'Use the same trusted signing tool and Apple account to refresh the app. Check the new expiry date there.',
    'Open Nuvio again. If iOS asks about trust, verify the signing profile belongs to you before proceeding.'
  ], ['Sideloading on iPhone or iPad', siteRoutes.ios + '#sideloading'])

function iosInstall(platform: Platform) {
  return ask('ios-install-method', 'How did you install Nuvio?',
    'Developer settings only apply to a sideloaded IPA.',
    ['Sideloaded IPA', ask('ios-signing-state', 'What does iOS show?',
      'Check the message on the device or in your signing tool.',
      ['Expired or no longer available', iosSigning],
      ['Developer Mode or trust required', fix('ios-trust', 'Check the signing profile on this device',
        'iOS needs to trust your own development profile before this sideloaded copy can open.', [
          'In Settings → General → VPN & Device Management, verify that the developer account is yours. Do not trust an unfamiliar profile.',
          'If requested, review Developer Mode under Privacy & Security. Follow the device prompts, restart and try opening Nuvio again.'
        ], ['iOS setup steps', siteRoutes.ios + '#sideloading'])],
      ['Another error or not sure', installationError(platform)])],
    ['An existing App Store or TestFlight copy', storeInstall],
    ['Not sure or not installed yet', installation(platform)])
}

const tizenConnection = fix('tizen-setup', 'Pair the installer with the Samsung TV',
  'The TV and the installer need each other’s addresses, not the same address in both places.', [
    'Put both devices on the same local network. In the TV’s Apps screen, open Developer Mode and enter the installer device’s current local IP under Host PC IP.',
    'Restart the TV. Select Samsung Tizen in the installer and enter the TV’s IP address there. Retry the connection.'
  ], ['Samsung connection checks', siteRoutes.tizen + '#troubleshooting'])

const webosSession = fix('webos-session', 'Check the LG developer session',
  'When a developer session expires, LG can remove sideloaded apps.', [
    'Open Developer Mode on the TV. If time remains, extend the session before it expires.',
    'If it already expired, enable Developer Mode again, restart and reinstall any missing developer apps. An expired session cannot be extended.'
  ], ['LG Developer Mode instructions', 'https://webostv.developer.lge.com/develop/getting-started/developer-mode-app'])

function smartTVInstall(platform: Platform) {
  if (platform.id === 'tizen') {
    return ask('tizen-error', 'Where does Samsung setup stop?',
      'The Tizen package and the Android TV package are different.',
      ['The installer cannot connect (SDB)', tizenConnection],
      ['Certificate or signing error', fix('tizen-certificate', 'Check the certificate for this TV',
        'A Samsung developer certificate needs to cover the TV’s device ID (DUID).', [
          'Connect the intended TV, then check whether the installer’s signing profile includes its DUID.',
          'Use the installer’s Samsung sign-in and certificate flow with this TV connected. Keep the original signing profile for updates.'
        ], ['Samsung certificate checks', siteRoutes.tizen + '#troubleshooting'])],
      ['I need the right installer', installation(platform)],
      ['Other error or not sure', installationError(platform)])
  }

  return ask('webos-error', 'What happens on the LG TV?',
    'Open the Developer Mode app on the TV to check the session and pairing details.',
    ['Session expired or Nuvio disappeared', webosSession],
    ['Pairing or connection fails', fix('webos-setup', 'Reconnect the LG installer',
      'The installer needs an active session and the current pairing details.', [
        'Check that Developer Mode is active, then turn on Key Server for pairing. Put the installer and TV on the same local network.',
        'Enter the TV’s current IP and the case-sensitive passphrase from Developer Mode. Retry pairing, keeping the passphrase private.'
      ], ['LG installation guide', siteRoutes.webos])],
    ['I need the right installer', installation(platform)],
    ['Other error or not sure', installationError(platform)])
}

function desktopInstall(platform: Platform) {
  const checkPackage = installation(platform)
  const detail = platform.id === 'linux'
    ? ask('linux-format', 'Which file are you opening?', 'Check the extension on the downloaded release asset.',
        ['AppImage', fix('appimage-permission', 'Make the AppImage executable',
          'An AppImage runs directly. A companion .zsync file is not the app.', [
            'Confirm you downloaded the official .AppImage matching your processor. Open its file properties and allow execution for your user.',
            'Launch that file as your normal user. If it reports missing runtime support, try a package made for your distribution instead.'
          ], ['AppImage instructions', siteRoutes.linux + '#appimage'])],
        ['Flatpak', fix('flatpak', 'Install the bundle with Flatpak',
          'Flatpak bundles require Flatpak support on the system.', [
            'Confirm Flatpak is installed for your distribution and that the bundle matches your CPU.',
            'Open the .flatpak bundle with your software manager. Let it resolve required runtimes, then launch Nuvio from the app menu.'
          ], ['Flatpak instructions', siteRoutes.linux + '#flatpak'])],
        ['DEB, RPM or not sure', checkPackage])
    : checkPackage
  return ask('desktop-install', 'What’s stopping the installation?',
    packageAdvice[platform.id],
    ['Package choice or file will not open', detail],
    ['Security or administrator warning', securityWarning(platform)],
    ['Not enough free space', deviceLimit],
    ['Another error or not sure', installationError(platform)])
}

function install(platform: Platform) {
  switch (platform.id) {
    case 'android-mobile':
    case 'android-tv': return androidInstall(platform)
    case 'ios': return iosInstall(platform)
    case 'webos':
    case 'tizen': return smartTVInstall(platform)
    default: return desktopInstall(platform)
  }
}

function update(platform: Platform) {
  const hasStore = ['android-mobile', 'android-tv', 'ios'].includes(platform.id)
  const missing = fix('update-channel', 'Check the release channel',
    'The latest beta and the latest stable build may not be the same version.', [
      'Check the installed version and where it came from. Compare it with the same platform and channel on the official releases page.',
      'If a newer compatible build exists, follow the original installer’s update process. Keep a private backup of your configuration and avoid uninstalling to force an update.'
    ], officialRelease(platform))

  return ask('update-stage', 'What happens when you update?',
    'Keep the current installation until you’ve identified the channel and checked the error.',
    ['I can’t find a newer release', missing],
    ['The installer fails', install(platform)],
    ...(hasStore ? [['My app store won’t update it', storeInstall] as const] : []),
    ['The old version still opens', fix('update-copy', 'Check which copy is opening',
      'A shortcut can still point to an older installation after a successful update.', [
        'Fully close the app. Launch it directly from the installed apps list and compare the version shown in the app with the release you installed.',
        'If a second copy or channel exists, check which one has your profiles and settings. Update the shortcut rather than deleting either copy.'
      ], officialRelease(platform))],
    ['Another error or not sure', installationError(platform)])
}

function crash(platform: Platform) {
  const android = platform.id === 'android-mobile' || platform.id === 'android-tv'
  const restart = fix('stale-app-data', 'Restart without resetting your setup',
    'A clean restart tests a temporary launch problem without removing your accounts or sources.', [
      'Fully close Nuvio, restart the device and open the app again.' + (android ? ' If it still closes, use Settings → Apps → Nuvio → Storage → Clear cache, not Clear data.' : ''),
      'If the crash repeats, check the release notes for your OS and note the last screen you see before it closes.'
    ], officialRelease(platform))
  const extra = platform.id === 'tizen'
    ? ['Black screen on Tizen build 1.5.8', fix('tizen-launch', 'Update the TV app in place',
        'The Samsung launch issue in 1.5.8 was fixed in 1.5.9.', [
          'Use the TV installer to update to 1.5.9 or newer. Keep the existing app and its data.',
          'Reopen Nuvio. A black screen only after pressing Play is a separate playback issue.'
        ], ['Samsung launch fix', 'https://github.com/NuvioMedia/NuvioTVSmart/releases/tag/1.5.9'])] as const
    : platform.id === 'webos' ? ['Developer session expired', webosSession] as const
    : platform.id === 'ios' ? ['Sideloaded app says it expired', iosSigning] as const
    : null

  return ask('launch-error', 'What do you see when the app opens?',
    'If only a video goes black after you press Play, choose the playback issue instead.',
    ['It freezes or closes immediately', restart],
    ['Device or OS not supported', fix('platform-support', 'Check the system requirements',
      packageAdvice[platform.id], [
        'Compare the device model, OS version and processor with the supported builds. Confirm the app came from the official release for that platform.',
        'Check for an OS update through your device settings. If there is no compatible build, use a supported device rather than forcing an install.'
      ], officialRelease(platform))],
    ...(extra ? [extra] : []),
    ['It still fails after a restart', fix('crash-report', 'Record where startup stops',
      'A repeatable launch failure is easier to investigate with the exact build and device details.', [
        'Compare the installed version and OS with the release notes. Check for an update from the same channel.',
        'If it still crashes, note your device model, OS, app version and last visible screen. Avoid clearing data before backing up your setup.'
      ], helpGuide)])
}

const accountGuide: Guide = ['Sign-in troubleshooting', siteRoutes.troubleshooting + '#_2-4-login-account-issues']

const login = ask('login-error', 'Where does sign-in get stuck?',
  'Keep passwords, QR codes and one-time codes private.',
  ['The QR code or pairing code fails', fix('pairing-code', 'Pair with a fresh code',
    'A code can expire or refer to a different device session.', [
      'Open sign-in again on the device you want to pair. Use the new code or QR shown there.',
      'Check the Nuvio account in your browser, approve only your own device, then return to the app to confirm the profile.'
    ], accountGuide)],
  ['Password rejected or forgotten', fix('password-reset', 'Verify your Nuvio sign-in',
    'This is the account used to sign in to Nuvio, not a tracker or source account.', [
      'Open nuvio.tv directly and check the email and sign-in method you originally used.',
      'If you used a password, use Forgot password there. After resetting it, sign in again on the affected device.'
    ], ['Nuvio website', 'https://nuvio.tv/'])],
  ['Session expired or signed out', ask('clock-correct', 'Are the date and time correct?',
    'Check the device clock and time zone. A large difference can invalidate a sign-in session.',
    ['Yes, they match', fix('account-session', 'Start a fresh sign-in session',
      'An old session can fail after an update or a password change.', [
        'If the status monitor shows an incident, wait for recovery before changing your account.',
        'Close the app, reopen it and sign back in to the same account. Verify the profile before restoring anything.'
      ], accountGuide)],
    ['No or not sure', fix('device-clock', 'Check automatic date and time',
      'An incorrect clock can make a new sign-in token look expired.', [
        'Compare the clock with another device. Enable automatic time and the correct time zone if they differ.',
        'Restart Nuvio and request a new sign-in code or session.'
      ], accountGuide)])],
  ['It keeps loading or I’m not sure', ask('internet-works', 'Do other apps load on this device?',
    'Open a normal website or another online app on the same device.',
    ['Yes', compareNetwork], ['No', localNetwork], ['Not tested yet', compareNetwork])])

export const setupIssues = [
  issue('install', 'install-error', 'I can’t install Nuvio', 'Download, installer or permission errors', 'app not installed apk ipa msi dmg tizen webos developer mode', install),
  issue('install', 'wont-update', 'Nuvio won’t update', 'A new version won’t replace the current one', 'upgrade install package signature store', update),
  issue('install', 'crashes', 'The app won’t open', 'It freezes, crashes or shows a blank screen at launch', 'startup black screen crash closes expired', crash),
  issue('install', 'login', 'I can’t sign in', 'Password, pairing code or an expired session', 'login log in account qr code signed out link device logon signin', () => login)
]

export { installation }
