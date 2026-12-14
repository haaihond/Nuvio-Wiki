import { siteRoutes } from '../../../routes.mts'
import { ask, fix, issue, sourceTest, compareNetwork, type Guide, type Platform } from './core.ts'

const decoderGuide: Guide = ['Player and decoder options', siteRoutes.player + '#player-and-decoder-options']
const selectionGuide: Guide = ['Stream selection', siteRoutes.player + '#stream-selection-and-stream-auto-play']
const audioGuide: Guide = ['Audio settings', siteRoutes.player + '#audio-settings']
const subtitleGuide: Guide = ['Subtitle preferences', siteRoutes.player + '#subtitle-preferences']
const syncGuide: Guide = ['Subtitle timing', siteRoutes.troubleshooting + '#_1-5-subtitles-not-working']

const basicVideo = fix('video-comparison', 'Compare a simpler video file',
  'The file extension alone does not tell you which video and audio formats are inside.', [
    'Choose another source for the same title. If available, try 1080p SDR with H.264 video and stereo AAC audio.',
    'If that works, compare the original video format, HDR tag and audio track. Keep the compatible source instead of resetting the app.'
  ], decoderGuide)

function decoder(platform: Platform) {
  const tv = platform.id === 'android-tv'
  const mobile = platform.id === 'android-mobile'
  return fix('codec-renderer', 'Compare the same file in another player',
    'Keeping the file the same helps separate player compatibility from source availability.', [
      tv || mobile
        ? 'If both are offered in Playback settings, switch between ExoPlayer and libmpv for one test. Alternatively, try an installed external player such as VLC.'
        : 'Try the same file in another supported player or on a second device. If neither is available, compare a direct H.264/SDR source.',
      'If only one player fails, use the working one and note the file format. If the file fails everywhere, try a different source.'
    ], decoderGuide)
}

function colors(platform: Platform) {
  const androidTV = platform.id === 'android-tv'
  const androidMobile = platform.id === 'android-mobile'
  const hint = androidTV
    ? 'For DV7 on ExoPlayer, look under Playback → Video → Dolby Vision Handling. Compare Auto with the HDR10 base layer on an HDR10-capable display, if offered.'
    : androidMobile
      ? 'If the file is DV7 and your build offers DV7 → HEVC fallback, test it once. Restore the original setting if it does not help.'
      : 'Check whether the display, player and any connected receiver support this particular HDR format. Use an SDR version when in doubt.'
  return ask('colors-source', 'Are the colors wrong only on HDR or Dolby Vision files?',
    'Compare the same scene in a standard dynamic range (SDR) version, if available.',
    ['Yes, SDR looks normal', fix('dolby-vision', 'Match the HDR format to the display',
      'If SDR looks correct, the HDR or Dolby Vision profile may not work with this playback setup.', [
        'Choose an SDR source or a supported HDR format. Check the original file’s Dolby Vision profile before changing settings.',
        hint
      ], decoderGuide)],
    ['No, even SDR looks wrong', decoder(platform)],
    ['I haven’t compared them', basicVideo])
}

function stutter(platform: Platform) {
  const androidTV = platform.id === 'android-tv'
  const motion = androidTV
    ? fix('auto-frame-rate', 'Compare frame-rate matching',
        'Regular judder in a slow camera pan can come from the display and video running at different rates.', [
          'In Playback → Video, find Auto Frame Rate & Resolution if available. Note the original value and compare On start with Off.',
          'Replay the same pan after each change. Keep the smoother setting, or restore the original if switching causes display problems.'
        ], decoderGuide)
    : fix('frame-pacing', 'Compare the display and playback frame rates',
        'Evenly spaced jumps in camera pans can happen when the display cadence differs from the video.', [
          'Play the same scene on another screen or player. If available, compare the device’s match frame rate setting.',
          'If motion is choppy only on one file, try a different encode. If every screen shows it, check the source itself.'
        ], decoderGuide)

  const heavy = androidTV
    ? ask('tv-decoding', 'Does it happen with both internal players?',
        'If your build offers ExoPlayer and libmpv, compare the same demanding scene in both.',
        ['Only one player stutters', decoder(platform)],
        ['Both stutter on demanding files', fix('tunneled-playback', 'Test the TV’s hardware playback path',
          'High-resolution decoding can drop frames even while the stream arrives on time.', [
            'Try a lighter SDR file first. With ExoPlayer and a compatible device decoder, compare Tunneled Playback on and off if available.',
            'Turn it back off if audio, video or subtitles glitch. Avoid changing network buffers at the same time.'
          ], decoderGuide)],
        ['Not tested or not available', basicVideo])
    : basicVideo

  return ask('stutter-pattern', 'What does the uneven motion look like?',
    'Here the video keeps moving. If playback stops to show a spinner, choose Buffering instead.',
    ['Regular jumps during camera pans', motion],
    ['Dropped frames on 4K or HDR files', heavy],
    ['Choppy on most files', decoder(platform)],
    ['Only one file or not sure', sourceTest])
}

function buffering(platform: Platform) {
  const tv = platform.id === 'android-tv'
  const hostTest = fix('host-speed', 'Measure the stream, not just the connection',
    'A speed test can be fast while the path to one video host is slow.', [
      tv ? 'If available, open Settings → Advanced → Network tests → Run Last Played Stream Speed Test. This uses data. Compare the baseline before trying parallel connections.'
        : 'Run a speed test on this device. Compare two sources of similar bitrate from different hosts, on the same connection.',
      tv ? 'Keep parallel connections off unless the test improves on the baseline. Compare a different video host at the same bitrate.'
        : 'If just one host is slow, use the other source and retry later. If both stall, compare a trusted second connection.'
    ], tv ? ['Stream throughput test', siteRoutes.player + '#stream-throughput-diagnostics-advanced-parallel-test'] : ['Slow streams', siteRoutes.troubleshooting + '#_6-3-slow-stream-speeds'])

  return ask('buffer-scope', 'Which videos stop to load?',
    'A spinner or a pause to refill the video is buffering. Compare another source for the same title.',
    ['Only one file or host', sourceTest],
    ['Only higher-bitrate streams', fix('network-buffering', 'Try a lower bitrate first',
      'The data needed per second matters more than a fixed file size. Large peaks can empty the buffer.', [
        'Play the same scene from a lower-bitrate source. Keep the device and network unchanged.',
        'If that plays smoothly, choose a sustainable bitrate or adjust the source’s quality cap. If smaller files also pause, compare another host.'
      ], ['Buffering checks', siteRoutes.troubleshooting + '#_1-1-video-stutters-or-buffers'])],
    ['Several titles, even smaller files', ask('device-speed', 'Is the connection stable on this device?',
      'Test where you actually watch, not on a different device near the router.',
      ['Yes, other services play smoothly', hostTest],
      ['No, Wi-Fi drops or fluctuates', fix('wifi-quality', 'Test a steadier connection',
        'Signal drops can interrupt video even if a short speed test looks good.', [
          'Move closer to the router or try Ethernet where available. Compare the same file without changing playback settings.',
          'If that helps, try a less congested Wi-Fi band in range. If not, compare a different host.'
        ], ['Network checks', siteRoutes.troubleshooting + '#_6-3-slow-stream-speeds'])],
      ['Not tested yet', compareNetwork])],
    ['I haven’t compared sources', hostTest])
}

function p2p(platform: Platform) {
  const support = platform.id === 'ios'
    ? 'Nuvio’s full iOS build supports P2P. The App Store build does not.'
    : platform.id === 'webos' || platform.id === 'tizen'
      ? 'Tizen and webOS 3–4 support direct video but not raw P2P playback. Version 5 and later use a bundled service in supported builds.'
      : 'P2P support depends on the installed build and its playback options.'
  return ask('p2p-support', 'Does this build offer torrent playback?', support,
    ['No or I’m not sure', fix('p2p-build', 'Check the build before changing codecs', support, [
      'Check the release channel and OS version on this device. Compare an authorized direct HTTPS source.',
      'If the build lacks raw torrent playback, use a direct source or an existing compatible resolver. A paid service is not required for direct video.'
    ], ['Official releases for this device', platform.release])],
    ['Yes, only one torrent fails', sourceTest],
    ['Yes, all torrents fail', fix('p2p-source', 'Compare P2P and direct playback',
      'A torrent needs a working torrent engine and available peers. A direct stream uses a different path.', [
        'Compare a known legal, well-seeded torrent with a direct HTTPS video on the same device.',
        'If only torrents fail, check the build’s P2P settings and network policy. If you intended native Debrid resolution, check Connected Services instead.'
      ], ['How native resolution works', siteRoutes.addons + '#nuvio-s-native-debrid-integration'])])
}

const freshLink = fix('fresh-link', 'Pick a fresh link manually',
  'A saved link can expire, and an automatic selection rule can keep choosing the same broken source.', [
    'In stream selection, choose Manual. If present, disable Reuse Last Link and, for series, Reuse Binge Groups for this test.',
    'Reopen the title and select a fresh result. If it works, shorten the link cache duration or review the automatic source rules before switching them back on.'
  ], selectionGuide)

function playbackError(platform: Platform) {
  return ask('playback-error', 'What happens when you press Play?',
    'Use the source label and the exact message to choose the closest match.',
    ['“File type not supported” or a decoder error', ask('stream-type', 'What kind of source is it?',
      'A raw magnet or torrent needs a different playback path from a direct video link.',
      ['Raw P2P or magnet link', p2p(platform)],
      ['Direct video or a resolved Debrid link', decoder(platform)],
      ['Not sure', basicVideo])],
    ['It fails only when resuming or auto-playing', freshLink],
    ['One source fails, others play', sourceTest],
    ['Every file fails or the player closes', decoder(platform)],
    ['I’m not sure what the error means', basicVideo])
}

function blackScreen(platform: Platform) {
  return ask('picture', 'Which part of the picture is affected?',
    'This check is for a video that has started, not a blank screen when the app first opens.',
    ['Green, purple or washed-out video', colors(platform)],
    ['Black picture with sound on several files', decoder(platform)],
    ['One source has no picture', sourceTest],
    ['No picture or sound, or not sure', basicVideo])
}

const autoPlay = ask('auto-play', 'What gets selected automatically?',
  'Notice whether a different source works when you choose it manually.',
  ['An old or broken link on resume', freshLink],
  ['The wrong quality, language or provider', fix('auto-filter', 'Check the automatic selection rules',
    'Auto-play can prefer the first result or match a filter without picking your preferred file.', [
      'Switch to Manual for one title and check which sources are available. Compare Allowed Addons, Allowed Plugins and the active source scope where offered.',
      'Review any auto-play match rule. If the preferred source appears late, increase the selection timeout slightly and retest.'
    ], ['Automatic source selection', siteRoutes.player + '#stream-and-auto-play'])],
  ['I have to pick the same source every episode', fix('binge-group', 'Look for a matching binge group',
    'Reusing a source depends on the next episode offering a matching group. A particular file is never guaranteed.', [
      'Enable Auto-Play Next Episode and, where offered, Prefer Binge Group. Check that the source you want is allowed by your auto-play rules.',
      'Enable Reuse Binge Groups if you also want the same choice after returning to the series. If the next episode has no matching group, select a new source manually.'
    ], ['Next episode and binge groups', siteRoutes.player + '#next-episode'])],
  ['The next episode doesn’t start', fix('next-episode', 'Check the next-episode trigger',
    'The prompt and the automatic choice of a stream are separate steps.', [
      'Check whether the next episode is listed and plays manually. If it is missing, verify the episode metadata and source availability first.',
      'If manual playback works, check Auto-Play Next Episode and its threshold where offered. Compare with binge-group reuse disabled.'
    ], ['Next episode settings', siteRoutes.player + '#next-episode'])],
  ['Not sure', freshLink])

const quality = ask('quality-picker', 'Does the manual list include a higher quality?',
  'Look at the available results before changing display or network settings.',
  ['Yes, but a lower one starts', freshLink],
  ['No, only low-quality results appear', fix('quality-filter', 'Check quality limits at the source',
    'High-quality results can be filtered out or missing for that release.', [
      'Compare another title. Check for a maximum size, quality limit or excluded resolution in the addon or result settings.',
      'Relax one limit and refresh the source list. If only one title lacks higher quality, compare another available source.'
    ], ['Video quality checks', siteRoutes.troubleshooting + '#_1-4-poor-video-quality'])],
  ['Not sure', sourceTest])

export const videoIssues = [
  issue('playback', 'buffering-sub', 'Video keeps buffering', 'Playback stops, then resumes after loading', 'spinner buffering pauses freezes lag stuck slow streaming loading circle', buffering),
  issue('playback', 'stuttering-sub', 'Video stutters or judders', 'Choppy motion without a loading spinner', 'stuttering judder lag dropping frames fps frame rate choppy', stutter),
  issue('playback', 'file-type-unsupported', 'Playback fails or the file isn’t supported', 'An error appears or the player closes', 'failed to play file type unsupported not supported codec format error crash playback error mp4 mkv starting stream stuck loading video movie shows playing', playbackError),
  issue('playback', 'black-or-silent', 'Black screen or strange colors', 'Sound without a picture, or green and purple video', 'dolby vision dv7 hdr washed out black screen no picture video bad colours', blackScreen),
  issue('playback', 'p2p', 'A torrent won’t play', 'Raw P2P or magnet results fail', 'p2p peer to peer torrent unsupported', p2p),
  issue('playback', 'autoplay', 'Auto-play or resume picks the wrong link', 'Old link, wrong source or next episode', 'autoplay auto play expired link 403 binge group resume fails same source next episode always select', () => autoPlay),
  issue('playback', 'poor-quality', 'Video quality is too low', 'Missing HD or 4K options', 'resolution 1080p 720p blurry low quality', () => quality)
]

function noAudio(platform: Platform) {
  const tv = platform.id === 'android-tv'
  const samsungNote = platform.id === 'tizen'
    ? ' On Samsung, version 1.6.0 fixed a DTS/TrueHD issue after resuming or changing tracks. Check for an update if that matches.'
    : ''
  return ask('audio-pattern', 'What can you hear?',
    'Compare another audio track and, if possible, the device’s own speakers.',
    ['Music and effects, but very quiet dialogue', fix('audio-downmix', 'Try a stereo mix',
      'A surround track can lose dialogue when the output does not match your speakers.', [
        'Select a stereo track if available. Compare it with the original on the same speakers.',
        tv ? 'With ExoPlayer, look under Playback → Audio. If available, choose Prefer app decoders (FFmpeg), enable Downmix and select 2.0 for stereo. This disables tunneling.'
          : 'Check the device’s speaker layout. If a downmix option is available, match it to your actual output and compare the same scene.'
      ], audioGuide)],
    ['Sound on the device, not the receiver', fix('audio-output', 'Match the receiver’s audio format',
      'The file plays locally, but the output path may not carry its surround format.', [
        'Compare stereo or PCM output with the same receiver and cable. Confirm which formats the receiver can decode.',
        tv ? 'For an optical connection to a Dolby Digital receiver only, test Force AC-3 Transcoding if offered. Restore the previous output if it does not help.'
          : 'Use a supported audio track or output format and recheck the selected output device after reconnecting it.'
      ], audioGuide)],
    ['Silence on one or more files', fix('audio-track', 'Compare the audio track and output',
      'A track can be incompatible even when the picture plays.' + samsungNote, [
        'Check mute, volume and the selected audio output. Try an AAC stereo track or another source for the same title.',
        'If all tracks are silent, compare another app on the same output. If only Nuvio is affected, compare a second player where supported.'
      ], audioGuide)],
    ['Not sure yet', sourceTest])
}

function audioTiming(platform: Platform) {
  const savedDelay = platform.id === 'android-tv'
    ? 'On Android TV, check Remember audio delay per device in Playback → Audio. A saved offset can return when you reconnect an output.'
    : 'Compare the built-in speakers with headphones or another output, if available.'
  return ask('audio-offset', 'Does the sound stay out of step by the same amount?',
    'Replay a line of dialogue near the start and again later. Compare another file on the same output.',
    ['Yes, on more than one file', fix('audio-delay', 'Check the audio delay for this output',
      savedDelay, [
        'Note the current audio delay in the player or receiver. Compare with zero delay on one device at a time.',
        'If a fixed gap remains, adjust one delay control in small steps and replay the line. Restore settings that made no difference.'
      ], audioGuide)],
    ['The gap grows or only one file is affected', fix('audio-drift', 'Compare a different track or release',
      'A constant delay will not correct a gap that changes through the video.', [
        'Switch audio tracks if available and replay the same scene. Try a different source for the title.',
        'If only one file drifts, leave the device delay alone. If several drift, compare the same file in another supported player.'
      ], audioGuide)],
    ['I haven’t compared yet', sourceTest])
}

const audioLanguage = ask('audio-language', 'Is the language listed in the audio menu?',
  'Check the available tracks while the video is playing.',
  ['Yes, I can select it', fix('audio-language', 'Choose the track and set a preference',
    'A stored preference can select the right track only when the source includes it.', [
      'Select the language from Audio Track during playback.',
      'In audio settings, choose it as the preferred language and add a fallback if available. Test another file containing both tracks.'
    ], audioGuide)],
  ['No or I can’t find it', fix('audio-availability', 'Find a source with that audio track',
    'Language settings cannot add an audio track that is missing from the file.', [
      'Open the audio menu and compare the listed languages with a different source for this title.',
      'Choose a release that includes the language you need. If the track is present but silent, check the audio output instead.'
    ], audioGuide)])

function subtitles(platform: Platform) {
  const lgNote = platform.id === 'webos'
    ? ' On webOS 3–4, embedded track information is limited. Compare an external subtitle.'
    : ''
  return ask('tracks-listed', 'What appears in the subtitle menu?',
    'Check during playback and compare a built-in track with an external subtitle if available.',
    ['Tracks are listed but hidden or in the wrong language', fix('subtitle-settings', 'Select a full subtitle track manually',
      'Language filters and forced-only tracks can hide most dialogue.', [
        'Turn subtitles on and select a full track, not a forced-only track. Temporarily relax preferred-language filters if shown.',
        'If that works, set the correct preferred language. Check the subtitle size and position if text is still out of view.'
      ], subtitleGuide)],
    ['Embedded tracks work but addon subtitles are missing', fix('subtitle-addon', 'Check the subtitle addon separately',
      'Embedded tracks travel with the video. External tracks come from a different source.', [
        'Verify an enabled subtitle addon supports the title and language. Request tracks manually in the player.',
        'If your build offers Addon Subtitle Startup, Fast startup can skip the initial fetch. Try Preferred only, then reopen the video.'
      ], ['Subtitle addons', siteRoutes.addons + '#subtitle-addons'])],
    ['No tracks or not sure', fix('subtitle-source', 'Compare a second source with subtitles',
      'Not every file contains a subtitle track.' + lgNote, [
        'Try a source known to include subtitles, then check the track menu again. Remove language restrictions for this test.',
        'If no embedded track matches, try an external subtitle from a trusted source that matches this release.'
      ], subtitleGuide)])
}

const subtitleSync = ask('offset', 'Does the timing gap stay the same?',
  'Compare a line near the start with one later in the video.',
  ['Yes, always early or late', fix('subtitle-sync', 'Adjust the subtitle delay',
    'A constant gap can usually be corrected with a single offset.', [
      'Check that speech matches the picture first. Reset any unintended audio delay before adjusting subtitles.',
      'Use subtitle delay or offset in small steps if available. Recheck a later scene and reset the offset for unrelated files.'
    ], syncGuide)],
  ['No, it drifts or jumps', fix('subtitle-drift', 'Use a subtitle matched to this release',
    'Different edits or frame rates can make a fixed delay work for only part of the video.', [
      'Clear any temporary offset. Choose an embedded track or a subtitle for the same release and runtime.',
      'Check two scenes again. If offered, try automatic subtitle sync on a matching track.'
    ], syncGuide)],
  ['I haven’t compared scenes', sourceTest])

const subtitleStartup = ask('subtitle-startup', 'Is startup faster without the subtitle addon?',
  'Compare the same file using an embedded subtitle or temporarily disable just the suspect addon.',
  ['Yes, it starts faster', fix('subtitle-startup', 'Load the subtitle after playback begins',
    'The external subtitle request is adding time before the first frame.', [
      'Use an embedded track or request an external track once playback starts. Re-enable addons you disabled for the comparison.',
      'If your build offers Addon Subtitle Startup, try Fast startup for manual fetching or Preferred only for fewer results.'
    ], ['Subtitle startup modes', siteRoutes.player + '#addon-subtitle-startup'])],
  ['No, it still takes a long time', sourceTest],
  ['Not tested yet', fix('subtitle-comparison', 'Time the same file with and without the addon',
    'Changing the video source at the same time would make the cause harder to identify.', [
      'Note your enabled subtitle addons. Disable one temporarily and reopen the same video with a built-in track.',
      'Restore the addon and compare again. If the delay is unchanged, check the video host or player instead.'
    ], ['Subtitle providers', siteRoutes.addons + '#subtitle-addons'])])

export const trackIssues = [
  issue('tracks', 'no-audio', 'No sound or quiet dialogue', 'Silent tracks, missing voices or a soundbar problem', 'no audio silent muted receiver dialogue volume dts missing audio no voices', noAudio),
  issue('tracks', 'audio-sync', 'Audio is out of sync', 'Voices are early, late or drift over time', 'delay offset lip sync sound headphones bluetooth', audioTiming),
  issue('tracks', 'wrong-audio', 'Wrong audio language', 'Nuvio starts with a different track', 'dub default audio language track', () => audioLanguage),
  issue('tracks', 'subtitles-missing', 'Subtitles are missing', 'No tracks, hidden text or the wrong language', 'subs captions not working missing subtitles opensubtitles', subtitles),
  issue('tracks', 'subtitles-sync', 'Subtitles are out of sync', 'Lines appear early, late or drift over time', 'subtitle delay offset timing captions sync subs', () => subtitleSync),
  issue('tracks', 'subtitles-startup', 'Subtitles delay playback', 'Long wait for the first frame', 'subtitle startup slow addon loading stutter', () => subtitleStartup)
]
