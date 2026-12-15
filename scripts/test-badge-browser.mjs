// Exercises the built Vue tool in the real Notebook shell. No external
// network, API credentials or pre-existing browser profile are required.
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { preview } from 'vite'
import puppeteer from 'puppeteer'

const base = process.env.VITEPRESS_BASE || '/'
const supplied = process.env.NUVIO_BADGE_PREVIEW
if (supplied && !/^http:\/\/127\.0\.0\.1:\d+$/.test(supplied)) throw new Error('Tests only run on loopback.')
const site = supplied ? null : await preview({
  root: 'docs', configFile: false, base, appType: 'mpa', build: { outDir: '.vitepress/dist' },
  preview: { host: '127.0.0.1', port: 0 }
})
const origin = supplied || 'http://127.0.0.1:' + site.httpServer.address().port
const temp = await mkdtemp(join(tmpdir(), 'nuvio-badge-test-'))
const failures = []
let browser
const data = {
  source: 'local fixture',
  filters: [
    { id: 'r-4k', groupId: 'resolution', name: 'Frost', pattern: '(?i)frost', imageURL: 'https://images.example.test/custom.png', isEnabled: true, custom: [1, 2] },
    { id: 'aux', groupId: 'own', name: 'Off', pattern: 'foo', imageURL: '', isEnabled: false }
  ],
  groups: [
    { id: 'resolution', name: 'Resolution' },
    { id: 'own', name: 'Other', customGroup: true }
  ]
}
const raw = JSON.stringify(data)

async function pageFor(width) {
  const page = await browser.newPage()
  const touch = width < 600
  await page.setViewport({ width, height: touch ? 844 : 960, isMobile: touch, hasTouch: touch })
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }])
  page.setDefaultTimeout(20000)
  await page.setRequestInterception(true)
  page.on('request', request => {
    const url = new URL(request.url())
    if (url.origin === origin || url.protocol === 'blob:' || url.protocol === 'data:') return request.continue()
    if (url.hostname === 'raw.githubusercontent.com' && url.pathname.startsWith('/vowl313/NardBadges/')) {
      if (request.resourceType() === 'image') return request.respond({ status: 204 })
      if (url.pathname.endsWith('NardBadges.json')) return request.respond({
        status: 200, headers: { 'Access-Control-Allow-Origin': origin }, contentType: 'application/json', body: raw
      })
    }
    failures.push('Unexpected request: ' + url.hostname)
    return request.abort()
  })
  page.on('pageerror', err => failures.push(err.message))
  page.on('console', event => { if (event.type() === 'error') failures.push(event.text()) })
  await page.goto(origin + base + 'tools' + (touch ? '#badge-editor' : ''), { waitUntil: 'domcontentloaded' })
  if (!touch) await click(page, '.tool-entry[href$="#badge-editor"]')
  await page.waitForSelector('.badge-workbench')
  await page.evaluate(() => document.fonts.ready)
  return page
}
const click = (p, selector) => p.locator(selector).click()
const fill = (p, selector, text) => p.locator(selector).fill(text)
const value = (p, selector) => p.$eval(selector, el => el.value)
const count = (p, selector) => p.$$eval(selector, list => list.length)
const text = (p, selector) => p.$eval(selector, el => el.textContent)
const label = name => '[aria-label="' + name + '"]'
const close = async p => {
  await click(p, label('Close dialog'))
  await p.waitForSelector('dialog.be-modal', { hidden: true })
}
const waitFor = async (p, selector, snippet) => {
  try {
    await p.waitForFunction((s, t) => document.querySelector(s)?.textContent.includes(t), {}, selector, snippet)
  } catch {
    throw new Error('Expected ' + selector + ' to contain ' + snippet + '; got ' + await text(p, selector).catch(() => '[missing]'))
  }
}
async function fit(p) {
  await wait(90)
  const overflow = await p.evaluate(() => ({
    page: document.documentElement.scrollWidth - innerWidth,
    inside: [...document.querySelectorAll('.be-head,.be-modal,.be-modal-content,.be-inspect,.be-stream,.be-library,.be-layout,.be-list')]
      .filter(el => el.scrollWidth > el.clientWidth + 1).map(el => el.className)
  }))
  assert.ok(overflow.page < 2)
  assert.deepEqual(overflow.inside, [])
}
async function setTitle(p, title) {
  await click(p, '[title="Edit test title"]')
  await fill(p, label('Test stream title and details'), title)
  await click(p, label('Done editing title'))
}
async function exportSet(p) {
  await click(p, '.file-actions .be-primary')
  await p.waitForSelector(label('Badge JSON'))
  const content = await value(p, label('Badge JSON'))
  await close(p)
  return JSON.parse(content)
}
async function paste(p, payload) {
  await click(p, label('Import JSON'))
  await click(p, '.sources button:nth-child(2)')
  await fill(p, '.be-modal textarea', payload)
  await click(p, '.be-modal .be-primary')
}
async function upload(p, filename) {
  await click(p, label('Import JSON'))
  await p.waitForSelector('.be-modal input[type=file]')
  await (await p.$('.be-modal input[type=file]')).uploadFile(filename)
  await p.waitForSelector('.review')
}

async function editorFlow() {
  const p = await pageFor(1440)
  await waitFor(p, '.feedback', '2160p')
  assert.equal(await count(p, '.preview-badge'), 5)
  await fit(p)
  await click(p, label('Next example'))
  await waitFor(p, '.preview-strip', 'HDR10+')
  await click(p, label('Previous example'))
  await waitFor(p, '.feedback', '2160p')
  await click(p, label('Edit Atmos'))
  assert.equal(await value(p, '[name=name]'), 'Atmos')
  await click(p, '.be-list li:first-child .pick')
  await setTitle(p, 'Aurora.FROST')
  await waitFor(p, '.feedback', 'No match')
  await p.type('[name=keyword]', 'frost')
  await p.keyboard.press('Enter')
  await waitFor(p, '.feedback', 'FROST')
  await click(p, '.options label:last-child')
  await waitFor(p, '.feedback', 'No match')
  await click(p, label('Undo'))
  await waitFor(p, '.feedback', 'FROST')
  await click(p, label('Redo'))
  await waitFor(p, '.feedback', 'No match')
  await click(p, '.options label:last-child')
  await click(p, '.match-rule .be-segment button:last-child')
  assert.match(await value(p, '[name=pattern]'), /frost/)
  await fill(p, '[name=pattern]', '([')
  await waitFor(p, '.be-review', 'error')
  await click(p, '.file-actions .be-primary')
  await waitFor(p, '.be-modal', 'Fix first error')
  assert.equal(await count(p, 'dialog textarea[readonly]'), 1)
  await click(p, '.be-modal footer .be-primary')
  await p.waitForFunction(() => document.activeElement?.name === 'pattern')
  await fill(p, '[name=pattern]', '(?i)fr.st')
  await waitFor(p, '.feedback', 'FROST')
  await click(p, '.match-rule .be-segment button:first-child')
  await waitFor(p, '.confirm', 'custom logic')
  await click(p, '.confirm button:first-child')
  assert.equal(await value(p, '[name=pattern]'), '(?i)fr.st')
  console.log('✓ samples, live keyword edits, case sensitivity, undo/redo, protected regex conversion and error navigation')

  await click(p, '.tabs button:nth-child(2)')
  await click(p, label('Use mint preset'))
  assert.equal(await value(p, '[name=borderColor]'), '#FF41DA9A')
  await fill(p, '[name=tagColor]', '#8041DA9A')
  assert.equal(await value(p, label('Fill opacity')), '50')
  await click(p, '.image-tools button')
  await click(p, label('Use HEVC image'))
  assert.match(await value(p, '[name=imageURL]'), /codec-hevc.png$/)
  await click(p, '.tabs button:nth-child(3)')
  await fill(p, '[name=id]', 'frost-id')
  await click(p, label('Move badge down'))
  assert.equal(await value(p, '#be-priority'), '2')
  await fill(p, '#be-priority', '7')
  await p.keyboard.press('Enter')
  await p.waitForFunction(() => document.querySelector('.be-list li:nth-child(7)').classList.contains('be-current'))
  await click(p, label('Duplicate badge'))
  await p.waitForSelector('[name=name]')
  assert.equal(await value(p, '[name=name]'), '4K copy')
  await click(p, label('Delete badge'))
  await click(p, label('Undo'))
  assert.equal(await value(p, '[name=name]'), '4K copy')
  await click(p, label('Redo'))
  assert.equal(await count(p, '.be-list li'), 13)
  await click(p, '.be-library footer button')
  await fill(p, label('Group 1 ID'), 'source')
  await waitFor(p, 'dialog [role=alert]', 'unique')
  await fill(p, label('Group 1 ID'), 'new-resolution')
  await click(p, '.be-modal footer .be-primary')
  const result = await exportSet(p)
  assert.equal(result.filters[6].id, 'frost-id')
  assert.equal(result.filters[6].tagColor, '#8041DA9A')
  assert.equal(result.filters.filter(b => b.groupId === 'new-resolution').length, 3)
  await click(p, label('Filter badges'))
  await p.select(label('Filter by group'), 'source')
  assert.equal(await count(p, '.be-list li'), 3)
  await click(p, '.filters .be-row button:last-child')
  assert.equal(await count(p, '.be-list [aria-checked=false]'), 3)
  await click(p, '.filters .be-row button:last-child')
  await click(p, '.filters .be-row button:first-child')
  await click(p, label('Filter badges'))
  await click(p, '.desktop ' + label('Add badge'))
  await click(p, '[data-template="c-av1"]')
  await click(p, '[data-template="q-bluray"]')
  await click(p, '.be-modal footer .be-primary')
  await p.waitForFunction(() => document.querySelectorAll('.desktop .be-list li').length === 15)
  await click(p, label('Test streams'))
  await fill(p, '#be-tests', 'Frost.1080p.AV1.BluRay\nNo matches')
  await p.waitForFunction(() => document.querySelectorAll('.test-result').length === 2)
  assert.equal(await count(p, '.test-result .strip button'), 4)
  await click(p, '.be-modal .be-segment button:last-child')
  assert.equal(await count(p, '.test-result .strip button'), 3)
  await waitFor(p, '.test-result details', 'earlier badge')
  await click(p, '[aria-label^="Use test title 1:"]')
  await waitFor(p, '.be-stream .status', 'Group preview')
  await waitFor(p, '.preview-strip', 'AV1')
  await click(p, '.all-tools')
  await click(p, '.tool-entry[href$="#badge-editor"]')
  await waitFor(p, '.be-stream .status', 'Group preview')
  await p.reload({ waitUntil: 'domcontentloaded' })
  await p.waitForSelector('.be-library')
  assert.equal(await count(p, '.be-list li'), 15)
  assert.match(await text(p, '.be-stream h2'), /Aurora Ridge/)
  console.log('✓ palette, image picker, Android alpha, reorder, duplicate/delete, group migration, bulk filters, templates, comparison and reload')
  const second = await pageFor(1220)
  await fill(second, '[name=name]', 'Newer draft')
  await waitFor(p, '.be-warn[role=alert]', 'Another tab')
  await fill(p, '[name=name]', 'Do not overwrite')
  await wait(340)
  const stored = await p.evaluate(() => JSON.parse(localStorage.getItem('nuvio-badge-studio-v1')))
  assert.equal(stored.filters[0].name, 'Newer draft')
  await second.close()
  console.log('✓ concurrent tabs do not silently overwrite a newer draft')
  await p.evaluate(() => localStorage.removeItem('nuvio-badge-studio-v1'))
  await p.close()
}

async function fileFlow() {
  const p = await pageFor(1440)
  await paste(p, '{"filters":[')
  await waitFor(p, 'dialog [role=alert]', 'valid JSON')
  await close(p)
  const previous = await exportSet(p)
  await paste(p, raw)
  await waitFor(p, '.review', '2 badges')
  await close(p)
  assert.deepEqual(await exportSet(p), previous)
  await paste(p, raw)
  await click(p, 'input[value=append]')
  await click(p, 'dialog footer .be-primary')
  const merged = await exportSet(p)
  assert.equal(merged.filters.length, previous.filters.length + 2)
  assert.equal(merged.filters.at(-2).id, 'r-4k-2')
  assert.deepEqual(merged.filters.at(-2).custom, [1, 2])
  await click(p, label('Undo'))
  assert.deepEqual(await exportSet(p), previous)

  await click(p, label('Import JSON'))
  await click(p, '.sources button:nth-child(3)')
  await click(p, 'dialog .be-link')
  await click(p, 'dialog .be-primary')
  await waitFor(p, '.review', '2 badges')
  await click(p, 'dialog footer .be-primary')
  await setTitle(p, 'Frost')
  await waitFor(p, '.feedback', 'Frost')
  await click(p, '.file-actions .be-primary')
  await p.waitForSelector('dialog footer')
  const printed = await value(p, label('Badge JSON'))
  const set = JSON.parse(printed)
  assert.equal(set.source, data.source)
  assert.equal(set.groups[1].customGroup, true)
  assert.equal(set.filters[1].isEnabled, false)
  assert.deepEqual(set.filters[0].custom, [1, 2])
  await click(p, 'dialog footer button:first-child')
  await waitFor(p, 'dialog [role=status]', 'Copied')
  assert.equal(await p.evaluate(() => navigator.clipboard.readText()), printed)
  await click(p, 'dialog footer .be-primary')
  const file = join(temp, 'nuvio-badges.json')
  let saved = ''
  for (let n = 0; n < 60 && !saved; n++) {
    await wait(50)
    saved = await readFile(file, 'utf8').catch(() => '')
  }
  assert.equal(saved, printed)
  await close(p)
  await click(p, label('Import JSON'))
  await click(p, '.sources button:last-child')
  await click(p, 'dialog footer .be-primary')
  assert.equal(await count(p, '.be-list li'), 13)
  await upload(p, file)
  await click(p, 'dialog footer .be-primary')
  assert.deepEqual(await exportSet(p), set)
  await click(p, label('Undo'))
  assert.equal(await count(p, '.be-list li'), 13)
  console.log('✓ malformed input, cancel, append with duplicate-ID handling, URL fixture, clipboard, browser download, starter and file round-trip')

  if (process.env.NUVIO_COMMUNITY_FIXTURE) {
    const file = process.env.NUVIO_COMMUNITY_FIXTURE
    const input = JSON.parse(await readFile(file, 'utf8'))
    await upload(p, file)
    await click(p, 'dialog footer .be-primary')
    const output = await exportSet(p)
    assert.equal(output.filters.length, input.filters.length)
    for (const [i, row] of input.filters.entries()) {
      for (const [key, val] of Object.entries(row)) assert.deepEqual(output.filters[i][key], val)
    }
    assert.equal(output.groups.length, input.groups.length)
    for (const [i, row] of input.groups.entries()) {
      for (const [key, val] of Object.entries(row)) assert.deepEqual(output.groups[i][key], val)
    }
    await fit(p)
    console.log('✓ preserved all original fields on ' + output.filters.length + ' community badges and ' + output.groups.length + ' groups')
  }
  await p.evaluate(() => localStorage.removeItem('nuvio-badge-studio-v1'))
  await p.close()
}

async function backupAndKeyboardFlow() {
  const p = await pageFor(1440)
  const file = join(temp, 'large.json')
  const limit = 2 * 1024 * 1024
  const fixture = { ...data, note: 'Café', padding: '' }
  fixture.padding = '.'.repeat(limit - 178 - Buffer.byteLength(JSON.stringify(fixture)))
  await writeFile(file, JSON.stringify(fixture))
  await upload(p, file)
  await click(p, 'dialog footer .be-primary')
  await click(p, '.file-actions .be-primary')
  const printed = await value(p, label('Badge JSON'))
  assert.ok(Buffer.byteLength(printed) <= limit)
  const backup = join(temp, 'nuvio-badges.json')
  await rm(backup, { force: true })
  await click(p, 'dialog footer .be-primary')
  await waitFor(p, 'dialog [role=status]', 'Download requested')
  for (let i = 0; i < 100; i++) {
    if (await readFile(backup, 'utf8').catch(() => '') === printed) break
    await wait(50)
  }
  assert.ok(await readFile(backup, 'utf8') === printed, 'Downloaded backup differs from preview')
  await close(p)
  await click(p, label('Undo'))
  await upload(p, backup)
  await click(p, 'dialog footer .be-primary')
  const restored = await exportSet(p)
  assert.ok(restored.padding === fixture.padding)
  assert.equal(restored.note, fixture.note)
  assert.deepEqual(restored.filters[0].custom, [1, 2])
  assert.equal(restored.filters[1].isEnabled, false)
  console.log('✓ near-limit UTF-8 backup reopens via a browser download and file import')

  const filters = Array.from({ length: 1500 }, (_, i) => ({
    id: 'id-' + i, name: 'Rule ' + i, pattern: 'rule', groupId: 'test'
  }))
  await writeFile(file, JSON.stringify({ filters }))
  await upload(p, file)
  await click(p, 'dialog footer .be-primary')
  await p.waitForSelector('.desktop .be-list li:nth-child(1500)')
  await p.focus('.be-skip')
  await p.keyboard.press('Enter')
  await p.waitForFunction(() => document.activeElement?.name === 'name')
  assert.equal(await value(p, '[name=name]'), 'Rule 0')
  await p.focus('.desktop .be-list li:nth-child(2) .pick')
  await p.keyboard.press('Enter')
  await p.waitForFunction(() => document.activeElement?.name === 'name' && document.activeElement.value === 'Rule 1')
  console.log('✓ keyboard skip and selection go straight to the inspector with 1,500 rules')
  await p.close()
}

async function landscapeFlow() {
  const p = await pageFor(390)
  for (const [width, height] of [[844, 390], [667, 375], [568, 320]]) {
    await p.setViewport({ width, height, isMobile: true, hasTouch: true, isLandscape: true })
    await p.tap('.be-mobile button:first-child')
    await p.waitForSelector('dialog[open]')
    await p.tap('dialog ' + label('Filter badges'))
    await p.waitForSelector('dialog .filters')
    await p.select('dialog ' + label('Filter by group'), 'audio')
    await fit(p)
    const row = 'dialog .be-list li:first-child .pick'
    assert.ok(await p.$eval(row, el => {
      const r = el.getBoundingClientRect()
      const list = el.closest('ol').getBoundingClientRect()
      return r.height > 0 && list.height >= r.height && r.top >= list.top && r.bottom <= list.bottom &&
        el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
    }), 'First filtered result clipped at ' + width + '×' + height)
    await p.tap(row)
    await p.waitForSelector('dialog', { hidden: true })
    assert.equal(await value(p, '[name=name]'), 'Atmos')
  }
  console.log('✓ touch filters and selection at 844×390, 667×375 and 568×320')
  await p.close()
}

async function mobileFlow() {
  const p = await pageFor(390)
  const tap = async selector => { await p.waitForSelector(selector, { visible: true }); await p.tap(selector) }
  await fit(p)
  await tap('.be-mobile button:first-child')
  await p.waitForSelector('dialog[open]')
  await fill(p, 'dialog input[type=search]', 'Atmos')
  await tap('dialog .be-list li:first-child .pick')
  await p.waitForSelector('dialog', { hidden: true })
  assert.equal(await value(p, '[name=name]'), 'Atmos')
  await tap('.be-mobile button:last-child')
  await tap('dialog .be-tinted')
  await fill(p, '[name=name]', 'Mobile example')
  await p.type('[name=keyword]', 'Mobile')
  await p.keyboard.press('Enter')
  await click(p, '.tabs button:nth-child(2)')
  await fill(p, '[name=imageURL]', 'https://images.example.test/badge.png')
  await click(p, label('Use sky preset'))
  await fit(p)
  const output = await exportSet(p)
  const custom = output.filters.find(item => item.name === 'Mobile example')
  assert.ok(custom)
  assert.match(custom.pattern, /Mobile/)
  for (const width of [320, 375, 390, 430, 768, 1024, 1070, 1440]) {
    await p.setViewport({ width, height: 840, isMobile: true, hasTouch: true })
    await fit(p)
  }
  console.log('✓ touch selection, custom badge, keyword and appearance edits, export, no overflow from 320 to 1440 px')
  await p.close()
}

try {
  browser = await puppeteer.launch({ headless: 'shell' })
  await browser.defaultBrowserContext().overridePermissions(origin, ['clipboard-read', 'clipboard-write', 'clipboard-sanitized-write'])
  await browser.defaultBrowserContext().setDownloadBehavior({ policy: 'allow', downloadPath: temp })
  await editorFlow()
  await fileFlow()
  await landscapeFlow()
  await mobileFlow()
  await backupAndKeyboardFlow()
  assert.deepEqual(failures, [])
} catch (error) {
  console.error(failures)
  for (const page of await browser?.pages() || []) {
    if (page.url().startsWith(origin)) console.error(await page.evaluate(() => document.querySelector('.badge-workbench')?.innerText.slice(-1600)))
  }
  throw error
} finally {
  await browser?.close()
  await site?.close()
  await rm(temp, { recursive: true, force: true })
}
