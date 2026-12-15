import assert from 'node:assert/strict'
import test from 'node:test'
import { testBadgePattern, validateBadgeDocument, type EditorBadge } from '../badgeEditorUtils.ts'
import {
  arrangeMatches, availableId, emptyRule, keywordsToPattern, mergeSets,
  MAX_BYTES, patternToKeywords, readSet, samples, serialize, starterSet, templates
} from './model.ts'

function check(filters: EditorBadge[], stream: string, groups = false) {
  const match = filters.map(b => testBadgePattern(b.pattern, stream))
  const result = arrangeMatches(filters, match, groups ? 'groups' : 'apps')
  return result.shown.map(i => filters[i].name)
}

test('keywords round-trip special regex characters, separators and flags', () => {
  for (const sensitive of [false, true]) for (const whole of [false, true]) {
    const rule = { keywords: ['C++', 'x.y', 'a|b', 'a\\b', '(^foo)$', 'x?{}*[]', 'Café'], sensitive, whole }
    const pattern = keywordsToPattern(rule)
    assert.deepEqual(patternToKeywords(pattern), rule)
    for (const token of rule.keywords) assert.equal(testBadgePattern(pattern, 'x_' + token + '_y').matches, true)
    assert.equal(testBadgePattern(pattern, 'c++').matches, !sensitive)
    assert.equal(testBadgePattern(pattern, 'XC++Y').matches, !whole)
    assert.equal(testBadgePattern(pattern, 'xay').matches, false)
  }
  assert.equal(keywordsToPattern(emptyRule()), '')
  assert.equal(patternToKeywords('(?i)(?:2160p?|4K)'), null)
  assert.equal(patternToKeywords('(?i)\\bDV\\b'), null)
})

test('templates work with the bundled title examples and common stream punctuation', () => {
  const starter = starterSet()
  assert.deepEqual(validateBadgeDocument(starter.filters, starter.groups), [])
  assert.equal(new Set(templates.map(row => row.id)).size, templates.length)
  assert.deepEqual(check(starter.filters, samples[0].text), ['4K', 'WEB-DL', 'Dolby Vision', 'Atmos', '7.1'])
  assert.deepEqual(check(starter.filters, samples[1].text), ['Full HD', 'WEB-DL', 'HDR10+', 'DTS:X', '5.1'])
  assert.deepEqual(check(starter.filters, 'Full HD.17.1.15.1.HDR10+'), ['Full HD', 'HDR10+'])
  assert.deepEqual(check(starter.filters, 'DDP5.1.HDR10'), ['HDR10', '5.1'])
  assert.deepEqual(check(starter.filters, samples.at(-1)!.text), [])
  assert.deepEqual(check(starter.filters, '2160p.1080p'), ['4K', 'Full HD'])
  assert.deepEqual(check(starter.filters, '2160p.1080p', true), ['4K'])
})

test('preview reasons are per row, even with repeated IDs', () => {
  const seed = starterSet().filters[0]
  const filters = Array.from({ length: 14 }, (_, i) => ({ ...seed, imageURL: 'https://example.test/' + i }))
  filters[0].isEnabled = false
  filters[1].imageURL = ''
  filters[3].imageURL = filters[2].imageURL.toUpperCase()
  filters[5].pattern = '('
  const patterns = filters.map(row => testBadgePattern(row.pattern, 'UHD'))
  const { shown, status } = arrangeMatches(filters, patterns, 'apps')
  assert.deepEqual(shown, [2, 4, 6, 7, 8, 9, 10, 11, 12])
  assert.deepEqual(status.slice(0, 6), ['off', 'image', 'visible', 'duplicate', 'visible', 'invalid'])
  assert.equal(status[13], 'limit')
  const grouped = arrangeMatches(filters, patterns, 'groups')
  assert.equal(grouped.status[2], 'priority')
  assert.equal(grouped.status[0], 'off')
})

test('append keeps non-conflicting IDs and carries unfamiliar fields through export', () => {
  const current = starterSet()
  current.extra = { changed: 'mine' }
  const input = {
    owner: 'demo', changed: 'theirs', extra: { custom: 2 },
    filters: [
      { id: 'r-4k', isEnabled: false, custom: { nested: true } },
      { id: 'Catalog.Original-ID', value: [1, 2] }
    ],
    groups: [{ id: 'resolution', name: 'Other' }, { id: 'new', name: 'New', weight: 5 }]
  }
  const imported = readSet('\uFEFF' + JSON.stringify(input))
  const result = mergeSets(current, imported)
  const exported = JSON.parse(serialize(result.result))
  assert.equal(result.renamed, 1)
  assert.equal(result.reused, 1)
  assert.equal(exported.filters.at(-2).id, 'r-4k-2')
  assert.equal(exported.filters.at(-2).isEnabled, false)
  assert.deepEqual(exported.filters.at(-2).custom, { nested: true })
  assert.equal(exported.filters.at(-1).id, 'Catalog.Original-ID')
  assert.deepEqual(exported.filters.at(-1).value, [1, 2])
  assert.deepEqual(exported.extra, { custom: 2 })
  assert.equal(exported.groups.at(-1).weight, 5)
  assert.equal(exported.groups[0].name, 'Resolution')
  assert.equal(exported.owner, 'demo')
  assert.equal(exported.changed, 'mine')
  assert.equal(current.filters.length, 13)
  assert.equal(availableId('badge', new Set(['badge', 'badge-2'])), 'badge-3')
})

test('invalid input fails before replacing a draft', () => {
  assert.throws(() => readSet('[]'), /filters/)
  assert.throws(() => readSet('{"filters":[{"isEnabled":1}]}'), /true or false/)
  assert.throws(() => readSet('{"filters":[1]}'), /object/)
  assert.throws(() => readSet('{"filters":[],"groups":true}'), /array/)
  assert.throws(() => readSet(JSON.stringify({ filters: Array(1501).fill({}) })), /1,500/)
  assert.throws(() => readSet('x'.repeat(2_097_153)), /2 MB/)
})

test('accepted UTF-8 sets stay readable at the byte limit, including unknown metadata', () => {
  const input = {
    metadata: { note: 'é', empty: '', payload: '' },
    filters: [
      { id: 'one', name: 'One', pattern: 'one', custom: { empty: '' } },
      { id: 'two', name: 'Two', pattern: 'two', isEnabled: false }
    ]
  }
  input.metadata.payload = 'a'.repeat(MAX_BYTES - 178 - Buffer.byteLength(JSON.stringify(input)))
  const set = readSet(JSON.stringify(input))
  const backup = serialize(set)
  assert.ok(Buffer.byteLength(backup) <= MAX_BYTES)
  assert.deepEqual(readSet(backup), set)
  assert.equal(serialize(readSet(backup)), backup)
  assert.throws(() => mergeSets(set, starterSet()), /2 MB/)
  assert.throws(() => readSet(JSON.stringify(input) + ' '.repeat(179)), /2 MB/)
})
