import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import test from 'node:test'
import { createSetupDoctorFeedbackStore } from '../../../../server/admin.js'
import { siteRoutes } from '../../routes.mts'
import {
  areas, chooseAnswer, diagnose, feedbackPayload, findIssues, issues, monitorState, platforms,
  type PlatformId, type Recommendation
} from './setupDoctorData.ts'
import type { Check } from './setup-doctor/core.ts'

function issue(id: string) {
  const item = issues.find(item => item.id === id)
  assert.ok(item, 'Unknown issue: ' + id)
  return item
}

// Follow visible labels without tying the scenarios to display order.
function follow(platform: PlatformId, id: string, ...choices: string[]) {
  const device = platforms.find(item => item.id === platform)!
  const answers: number[] = []
  for (const choice of choices) {
    const { check } = diagnose(device, issue(id), answers).visits.at(-1)!
    const matches = check.options.map(([label]) => label.includes(choice))
    assert.equal(matches.filter(Boolean).length, 1, check.prompt + ' → ' + choice)
    answers.push(matches.indexOf(true))
  }
  const report = diagnose(device, issue(id), answers)
  assert.ok(report.result, 'Unfinished: ' + report.visits.at(-1)?.check.prompt)
  return report.result
}

function walk(node: Check | Recommendation, visit: (result: Recommendation, path: number[]) => void,
  path: number[] = [], previous: string[] = []) {
  if (node.kind === 'fix') return visit(node, path)
  assert.ok(path.length < 7 && !previous.includes(node.id), 'Loop or overlong path: ' + node.id)
  assert.ok(node.prompt && node.hint && node.options.length >= 2)
  const labels = node.options.map(([label]) => label)
  assert.equal(new Set(labels).size, labels.length, node.id)
  node.options.forEach(([label, next], index) => {
    assert.ok(label && label.length <= 80, 'Feedback would truncate: ' + label)
    walk(next, visit, [...path, index], [...previous, node.id])
  })
}

test('all devices and issues lead to actionable steps and valid feedback records', t => {
  assert.equal(new Set(issues.map(item => item.id)).size, issues.length)
  assert.equal(new Set(platforms.map(item => item.id)).size, platforms.length)
  const store = createSetupDoctorFeedbackStore({ maxEntries: 1 })
  const outcomes = new Set<string>()
  let paths = 0
  for (const device of platforms) {
    for (const item of issues) {
      assert.ok(findIssues(item.area, '').includes(item))
      walk(item.start(device), (result, path) => {
        const report = diagnose(device, item, path)
        assert.deepEqual(report.result, result)
        assert.equal(report.visits.length, path.length)
        assert.ok(result.title && result.reason && result.steps.length >= 2 && result.steps.every(Boolean))
        assert.ok(result.guide[0] && /^(?:\/(?!\/)|https:\/\/)/.test(result.guide[1]))
        const payload = feedbackPayload(false, device, item, report, siteRoutes.setupDoctor)
        assert.equal(store.record(payload).ok, true)
        const [record] = store.snapshot().recent
        assert.deepEqual(record.answers, payload.answers)
        assert.deepEqual(record.results, payload.results)
        assert.equal(record.symptom.id, item.id)
        assert.equal(record.platform.id, device.id)
        assert.equal(record.area.label, areas[item.area])
        assert.equal(record.helpful, false)
        outcomes.add(result.id)
        paths++
      })
    }
  }
  t.diagnostic(platforms.length + ' devices, ' + issues.length + ' issues, ' + paths + ' paths, ' + outcomes.size + ' fixes')
})

// Dynamic links aren't in the server-rendered HTML that the regular checker scans.
const dist = new URL('../../dist/', import.meta.url)
test('each internal recommendation opens a real rendered guide and section', {
  skip: existsSync(new URL('index.html', dist)) ? false : 'Run npm run docs:build first'
}, t => {
  const links = new Set<string>()
  for (const device of platforms) {
    for (const item of issues) walk(item.start(device), result => {
      if (result.guide[1].startsWith('/')) links.add(result.guide[1])
    })
  }
  for (const link of links) {
    const [path, anchor] = link.slice(1).split('#')
    const filename = (path.endsWith('/') ? path + 'index' : path) + '.html'
    const html = readFileSync(new URL(filename, dist), 'utf8')
    if (anchor) assert.ok(html.includes('id="' + anchor + '"'), link)
  }
  t.diagnostic(links.size + ' distinct internal guides and anchors')
})

test('search crosses categories and prioritizes the symptom over a keyword match', () => {
  for (const [query, id] of [
    ['no streams found', 'no-streams'], ['I can’t log in', 'login'], ['black screen', 'black-or-silent'],
    ['black screen at launch', 'crashes'], ['file type not supported', 'file-type-unsupported'],
    ['subs out of sync', 'subtitles-sync'], ['no audio', 'no-audio'], ['audio delay', 'audio-sync'],
    ['Trakt progress', 'trakt-sync'], ['Real-Debrid', 'addon-debrid-error'], ['newznab', 'usenet']
  ]) assert.equal(findIssues('install', query)[0]?.id, id, query)
  assert.deepEqual(findIssues('common', 'xyzxyz'), [])
  assert.ok(findIssues('common', '  ').some(item => item.id === 'first-setup'))
})

test('package, launch and update advice follows the platform and channel', () => {
  for (const device of platforms) {
    const result = follow(device.id, 'first-setup', 'still need to install')
    assert.equal(result.guide[1], device.install)
  }
  assert.equal(follow('webos', 'install-error', 'Session expired').id, 'webos-session')
  assert.equal(follow('tizen', 'crashes', '1.5.8').id, 'tizen-launch')
  assert.equal(follow('ios', 'install-error', 'App Store').id, 'store-install')
  assert.equal(follow('ios', 'install-error', 'Sideloaded IPA', 'Expired').id, 'ios-signing')
  assert.equal(follow('android-tv', 'wont-update', 'installer fails', 'APK file', 'signature').id, 'signature-conflict')
  assert.equal(follow('linux', 'install-error', 'Package choice', 'AppImage').id, 'appimage-permission')
  assert.equal(follow('windows', 'install-error', 'Security').id, 'verify-package')
})

test('one missing title, a missing source, native resolution and addon credentials stay distinct', () => {
  const stream = (...answers: string[]) => follow('android-tv', 'no-streams', ...answers).id
  const addon = ['several titles', 'Streaming addon']
  assert.equal(stream('only this title'), 'title-availability')
  assert.equal(stream('haven’t added'), 'addon-disabled')
  assert.equal(stream('addon error', 'No addon supports'), 'source-type')
  assert.equal(stream(...addon, 'Connected Services', 'Not connected'), 'native-debrid-connection')
  assert.equal(stream(...addon, 'Inside an addon', 'API key'), 'debrid-session')
  assert.equal(stream(...addon, 'Direct links'), 'addon-config')
  assert.equal(stream('several titles', 'Built-in Usenet', 'indexer fails'), 'usenet-indexer')
  assert.equal(stream('several titles', 'An addon disappeared', 'No or not sure'), 'profile-mismatch')
  assert.equal(follow('android-mobile', 'manifest-error', 'Plugin repository').id, 'plugin-location')
})

test('video, tracks and sync checks distinguish builds and local vs remote symptoms', () => {
  assert.match(follow('ios', 'p2p', 'No or').reason, /App Store build does not/)
  assert.match(follow('webos', 'p2p', 'No or').reason, /3–4/)
  assert.equal(follow('android-tv', 'stuttering-sub', 'Regular jumps').id, 'auto-frame-rate')
  assert.equal(follow('macos', 'stuttering-sub', 'Regular jumps').id, 'frame-pacing')
  assert.equal(follow('android-tv', 'buffering-sub', 'higher-bitrate').id, 'network-buffering')
  assert.equal(follow('windows', 'subtitles-sync', 'drifts').id, 'subtitle-drift')
  assert.equal(follow('android-mobile', 'progress', 'device I watched', 'external player').id, 'external-scrobble')
  assert.equal(follow('ios', 'progress', 'another device', 'No or').id, 'profile-mismatch')
  assert.equal(follow('tizen', 'trakt-sync', 'Connected, but', 'Library').id, 'library-source')
  assert.equal(follow('linux', 'nothing-loads', 'they fail too').id, 'local-network')
})

test('review keeps selections but editing a previous answer discards obsolete data', () => {
  const item = issue('no-streams')
  const original = [1, 0, 0, 0]
  assert.equal(chooseAnswer(original, 1, 0), original)
  const edited = chooseAnswer(original, 0, 0)
  assert.deepEqual(edited, [0])
  const device = platforms[0]
  const report = diagnose(device, item, edited)
  assert.equal(report.result?.id, 'title-availability')
  const payload = feedbackPayload(true, device, item, report, siteRoutes.setupDoctor)
  assert.equal(payload.answers.length, 1)
  assert.doesNotMatch(JSON.stringify(payload), /Connected Services|query|search/i)
  assert.throws(() => feedbackPayload(true, device, item, diagnose(device, item, []), siteRoutes.setupDoctor))
})

test('missing, stale and incomplete status are not treated as healthy', () => {
  const now = Date.parse('2026-06-15T12:00:00Z')
  const fresh = { id: 'nuvio-tv', status: 'operational', checkedAt: new Date(now).toISOString() }
  const stale = { ...fresh, checkedAt: new Date(now - 3_600_000).toISOString() }
  assert.equal(monitorState(null, now), 'unknown')
  assert.equal(monitorState({ services: [stale] }, now), 'unknown')
  assert.equal(monitorState({ services: [{ ...fresh, id: 'unrelated' }] }, now), 'unknown')
  assert.equal(monitorState({ services: [fresh], partial: true }, now), 'unknown')
  assert.equal(monitorState({ services: [fresh] }, now), 'operational')
  assert.equal(monitorState({ services: [{ ...fresh, status: 'degraded' }] }, now), 'degraded')
  assert.equal(monitorState({ services: [fresh, { ...fresh, status: 'outage' }] }, now), 'outage')
})
