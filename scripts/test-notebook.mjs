// Run against the actual static output. No live APIs, demo credentials,
// account changes or access to a user's browser profile are required.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { setTimeout as wait } from 'node:timers/promises'
import { preview } from 'vite'
import puppeteer from 'puppeteer'

const base = process.env.VITEPRESS_BASE || '/'
const html = await readFile('docs/.vitepress/dist/overview.html', 'utf8')
for (const id of ['wiki-notebook', 'nd-notebook-layout', 'nd-sidebar', 'wiki-document', 'app', 'nd-page']) {
  assert.equal(html.split('id="' + id + '"').length, 2, 'Expected one server-rendered #' + id)
}
assert.match(html, /General Overview/)
assert.doesNotMatch(html, /class="(?:VPNav|VPSidebar|NuvioSidebar)/)

const server = await preview({
  root: 'docs', configFile: false, base, appType: 'mpa', build: { outDir: '.vitepress/dist' },
  preview: { host: '127.0.0.1', port: 0 }
})
const origin = 'http://127.0.0.1:' + server.httpServer.address().port
const apiCalls = []
const errors = []
let browser

async function localOnly(request) {
  const url = new URL(request.url())
  if (['blob:', 'data:'].includes(url.protocol)) return request.continue()
  const json = data => request.respond({
    status: 200, contentType: 'application/json',
    headers: { 'Access-Control-Allow-Origin': origin }, body: JSON.stringify(data)
  })
  if (url.origin !== origin) {
    // The generator normally gets a public template. This is intentionally
    // minimal and cannot describe a real add-on or account.
    if (url.hostname === 'raw.githubusercontent.com' && url.pathname.endsWith('.json')) {
      return json({ metadata: { id: 'tamtaro.complete', version: 'test', inputs: [] }, config: {} })
    }
    if (request.resourceType() === 'image') return request.respond({ status: 204 })
    return request.abort()
  }
  if (!url.pathname.includes('/api/')) return request.continue()
  const path = url.pathname
  apiCalls.push(path)
  // A generic HTTP 200 must not authorize the private dashboard.
  if (path === '/api/admin/session') return json({ ok: true })
  if (path === '/api/page-feedback') return json({ ok: true })
  if (path === '/api/status') return json({
    provider: url.searchParams.get('provider'), updatedAt: new Date().toISOString(),
    partial: false, services: [], notices: [], summary: { total: 0 },
    source: { label: 'Test monitor', url: origin }
  })
  if (path === '/api/ai/chat') return request.respond({
    status: 200, contentType: 'text/event-stream',
    body: 'data: {"text":"See **Quick start**."}\n\ndata: [DONE]\n\n'
  })
  errors.push('Unexpected API request: ' + path)
  return request.respond({ status: 404 })
}

async function open(path, width = 1440) {
  const page = await browser.newPage()
  page.setDefaultTimeout(30000)
  await page.setViewport({ width, height: 900 })
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }])
  await page.setRequestInterception(true)
  page.on('request', localOnly)
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => {
    if (message.type() === 'error' || message.text().includes('Hydration')) errors.push(message.text())
  })
  await page.goto(origin + base + path, { waitUntil: 'networkidle2' })
  await page.waitForSelector('#nd-page #wiki-document #app', { visible: true })
  return page
}

async function click(page, selector) {
  await page.locator(selector).click()
}

async function fit(page, width) {
  await page.setViewport({ width, height: 900 })
  await page.evaluate(() => document.fonts.ready)
  await wait(100)
  const { count, overflow } = await page.evaluate(() => ({
    count: document.querySelectorAll('#app').length,
    overflow: document.documentElement.scrollWidth - innerWidth
  }))
  assert.equal(count, 1, 'Lost or duplicated the Vue document on ' + page.url())
  assert.ok(overflow <= 1, page.url() + ' overflowed by ' + overflow + 'px at ' + width)
}

async function logoFlow() {
  const contrast = base + 'logo-contrast.png'
  const original = base + 'logo.png'
  const page = await open('')
  const visibleSources = selector => page.$$eval(selector, images =>
    images.filter(img => img.offsetWidth > 0).map(img => img.getAttribute('src'))
  )
  const isDark = () => page.evaluate(() => document.documentElement.classList.contains('dark'))
  async function checkHome() {
    const logo = await isDark() ? original : contrast
    assert.deepEqual(await visibleSources('#nd-subnav img'), [logo])
    assert.deepEqual(await visibleSources('.wiki-art-orbits img'), [logo])
    assert.deepEqual(await visibleSources('.wiki-art-devices img'), [original, original])
    assert.equal(await page.$eval('link[rel="icon"]', el => el.getAttribute('href')), contrast)
  }
  async function toggle() {
    const before = await isDark()
    await click(page, '#nd-sidebar [data-theme-toggle]')
    await page.waitForFunction(dark => document.documentElement.classList.contains('dark') !== dark, {}, before)
  }
  await checkHome()
  await toggle()
  await checkHome()
  if (!await isDark()) await toggle()
  await fit(page, 320)
  await checkHome()

  // A direct load in dark mode must also update the embedded, server-rendered bridge.
  await fit(page, 1440)
  await page.goto(origin + base + 'integrations/tmdb-mdblist-trakt', { waitUntil: 'networkidle2' })
  await click(page, '.bridge-toggle')
  await page.waitForSelector('.service-icon', { visible: true })
  assert.equal(await isDark(), true)
  assert.deepEqual(await visibleSources('.bridge .service-icon'), [base + 'service-logos/trakt.svg', original])
  await toggle()
  await page.waitForSelector('.bridge .service-icon[src="' + contrast + '"]', { visible: true })
  assert.deepEqual(await visibleSources('.bridge .service-icon'), [base + 'service-logos/trakt.svg', contrast])
  await page.close()
  console.log('✓ theme-aware desktop/mobile logos, fixed dark illustrations, tab icon and embedded Sync Bridge')
}

async function guideFlow() {
  const page = await open('')
  const link = path => '#nd-sidebar a[href="' + base + path + '"]'
  await click(page, link('overview'))
  await page.waitForSelector('#visual-architecture')
  await click(page, '#nd-toc a[href="#how-it-works"]')
  await page.waitForFunction(() => location.hash === '#how-it-works' && scrollY > 0)

  const before = await page.evaluate(() => document.documentElement.classList.contains('dark'))
  await click(page, '#nd-sidebar [data-theme-toggle]')
  await page.waitForFunction(wasDark => document.documentElement.classList.contains('dark') !== wasDark, {}, before)
  await click(page, '#nd-subnav [aria-controls="nd-sidebar"]')
  await page.waitForSelector('#nd-sidebar[data-collapsed="true"]')
  await click(page, '#nd-subnav [aria-controls="nd-sidebar"]')
  await page.waitForSelector('#nd-sidebar[data-collapsed="false"]')

  // The explicitly granted clipboard belongs only to this ephemeral context.
  await browser.defaultBrowserContext().overridePermissions(origin, ['clipboard-read', 'clipboard-write', 'clipboard-sanitized-write'])
  await click(page, '#nd-toc .wiki-page-actions button')
  await page.waitForFunction(async () => (await navigator.clipboard.readText()).startsWith('# General Overview'))

  await click(page, '.page-feedback button')
  await page.waitForFunction(() => document.querySelector('.page-feedback [role="status"]')?.textContent.includes('Thanks'))
  await click(page, '#nd-subnav button[aria-label*="language"]')
  await page.waitForSelector('[data-radix-popper-content-wrapper] button')
  await page.evaluate(() => [...document.querySelectorAll('[data-radix-popper-content-wrapper] button')]
    .find(button => button.textContent.includes('Nederlands')).click())
  await page.waitForFunction(() => document.documentElement.lang.startsWith('nl'))
  assert.equal(new URL(page.url()).pathname, base + 'nl/overview')
  await fit(page, 390)
  await page.close()
  console.log('✓ server HTML, guide navigation, theme, sidebar, Markdown, feedback and language')
}

const editors = {
  quickstart: '.quickstart',
  p2p: '.p2p-generator',
  'configuration-profiles': '.profile-tool',
  'sync-bridge': '.bridge',
  'stremio-migration': '.bridge',
  'profile-transfer': '.profile-tool',
  'badge-editor': '.badge-workbench'
}

async function directoryFlow() {
  const page = await open('tools')
  const ids = await page.$$eval('.tool-entry[href*="#"]', links => links.map(link => link.hash.slice(1)).sort())
  assert.deepEqual(ids, Object.keys(editors).sort())
  assert.equal(await page.$('.workspace [data-tool], .workspace > .wiki-tool'), null)
  for (const [id, selector] of Object.entries(editors)) {
    await click(page, '.tool-entry[href$="#' + id + '"]')
    await page.waitForSelector('[data-tool="' + id + '"] ' + selector, { visible: true })
    await page.waitForSelector('#nd-sidebar a[aria-current="page"][href$="#' + id + '"]')
    assert.equal(await page.$$eval('#nd-page h1', headings => headings.length), 1)
    for (const width of [320, 390, 768, 1024, 1440]) await fit(page, width)
    await click(page, '.all-tools')
    await page.waitForSelector('.directory')
  }
  await click(page, '.tool-entry[href$="/tools/setup-doctor"]')
  await page.waitForFunction(() => document.querySelector('#nd-page h1')?.textContent.includes('Setup Doctor'))
  await click(page, '#nd-sidebar a[href$="/status"]')
  await page.waitForSelector('#status-title')
  await click(page, '#nd-sidebar a[href$="/setup/"]')
  await page.waitForSelector('.profile-tool')
  await page.close()
  console.log('✓ all seven editors at five widths, Setup Doctor, status and shared setups')
}

async function historyFlow() {
  const page = await open('tools#quickstart')
  await click(page, '.quickstart button.source')
  await page.waitForSelector('#email')
  await page.type('#email', 'draft@example.test')
  await click(page, '#nd-sidebar [href$="#p2p"]')
  await page.waitForSelector('.p2p-generator')
  await page.goBack()
  await page.waitForSelector('#email')
  assert.equal(await page.$eval('#email', el => el.value), 'draft@example.test')
  await click(page, '#nd-sidebar [data-theme-toggle]')
  await click(page, '.all-tools')
  await click(page, '.tool-entry[href$="#quickstart"]')
  await page.waitForSelector('#email')
  assert.equal(await page.$eval('#email', el => el.value), 'draft@example.test')
  await page.focus('.skip-to-doc')
  await page.keyboard.press('Enter')
  assert.equal(new URL(page.url()).hash, '#quickstart')
  await page.waitForFunction(() => document.activeElement?.id === 'nd-page')
  await page.close()
  console.log('✓ bookmarked tool, browser history, in-memory drafts and keyboard skip')
}

async function bookmarksAndEntities() {
  const bookmark = await open('tools#trakt')
  await bookmark.waitForSelector('[data-tool="sync-bridge"] .bridge', { visible: true })
  await bookmark.waitForSelector('#nd-sidebar a[aria-current="page"][href$="#sync-bridge"]')
  assert.equal(new URL(bookmark.url()).hash, '#sync-bridge')
  await bookmark.close()

  for (const [lang, heading, phones] of [
    ['', 'Official Links & Resources', 'phones & tablets'],
    ['nl/', 'Officiële links & bronnen', 'telefoons & tablets']
  ]) {
    const page = await open(lang + 'overview')
    await page.keyboard.down('Control')
    await page.keyboard.press('k')
    await page.keyboard.up('Control')
    await page.waitForSelector('.wiki-search input')
    await page.type('.wiki-search input', 'tablets')
    const hit = '#wiki-results a[href*="official-links#downloads"]'
    await page.waitForSelector(hit)
    const plain = await page.$eval(hit, node => node.textContent)
    assert.ok(plain.includes(heading), plain)
    assert.ok(plain.includes(phones), plain)
    assert.doesNotMatch(plain, /&(?:amp|lt|gt|quot|#39);/)
    await page.locator('.wiki-search input').fill('No Streams Found')
    await page.waitForFunction(() => document.querySelector('#wiki-results')?.textContent.includes('"No Streams Found"'))
    await page.close()
  }
  console.log('✓ #trakt resolves to Sync Bridge and English/Dutch search renders plain headings, paths and excerpts')
}

async function searchFlow() {
  const page = await open('tools', 390)
  const trigger = '#nd-subnav [data-mobile-sidebar-toggle]'
  await click(page, trigger)
  await page.waitForFunction(() => document.activeElement?.matches('#nd-sidebar-mobile [data-mobile-sidebar-toggle]'))
  await page.keyboard.press('Escape')
  await page.waitForFunction(selector => document.activeElement?.matches(selector), {}, trigger)
  const input = '.wiki-search input'
  // Focus can return before the closing drawer's animation has finished.
  await page.waitForFunction(() => {
    const button = document.querySelector('#nd-subnav button[data-search]')
    if (!button) return false
    const box = button.getBoundingClientRect()
    return button.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2))
  })
  await click(page, '#nd-subnav button[data-search]')
  await page.waitForSelector(input)
  await page.type(input, 'badge editor')
  const result = '#wiki-results a[href$="#badge-editor"]'
  await click(page, result)
  await page.waitForSelector('.badge-workbench')
  assert.equal(new URL(page.url()).hash, '#badge-editor')

  await page.keyboard.down('Control')
  await page.keyboard.press('k')
  await page.keyboard.up('Control')
  await page.waitForSelector(input)
  const calls = apiCalls.length
  await page.type(input, 'nuvio-admin:invalid')
  await page.keyboard.press('Enter')
  assert.equal(await page.$eval(input, element => element.value), '')
  assert.equal(apiCalls.length, calls)
  assert.ok(await page.evaluate(() => ![localStorage, sessionStorage].some(
    storage => JSON.stringify(storage).includes('nuvio-admin:')
  )))
  await page.type(input, 'nuvio-admin:' + 'NotARealKey_0'.repeat(4))
  await page.keyboard.press('Enter')
  await page.waitForFunction(selector => document.querySelector(selector)?.value === '', {}, input)
  assert.deepEqual(apiCalls.slice(calls), ['/api/admin/session'])
  assert.ok(await page.$('.wiki-search[open]'))
  await page.type(input, 'Quick start')
  await page.waitForSelector('#wiki-results a[href*="quick-start"]')
  await page.keyboard.press('ArrowDown')
  assert.equal(await page.$eval(input, element => element.getAttribute('aria-activedescendant')), 'wiki-result-1')
  assert.equal(apiCalls.length, calls + 1, 'Local search contacted a service')
  await click(page, '.search-footer button')
  await page.waitForSelector('.answer strong')
  assert.equal(await page.$eval('.answer strong', node => node.textContent), 'Quick start')
  assert.equal(apiCalls.at(-1), '/api/ai/chat')
  await page.keyboard.press('Escape')
  await page.waitForSelector('.wiki-search', { hidden: true })
  await page.close()
  console.log('✓ mobile drawer, focus restore, search, private input isolation and explicit Ask AI')
}

try {
  browser = await puppeteer.launch({ headless: 'shell' })
  await logoFlow()
  await guideFlow()
  await directoryFlow()
  await historyFlow()
  await bookmarksAndEntities()
  await searchFlow()
  assert.deepEqual(errors, [])
} finally {
  await browser?.close()
  await server.close()
}
