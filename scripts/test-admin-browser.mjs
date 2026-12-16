// Run after docs:build and npm --prefix server ci. Exercise the normal Search
// Docs unlock, built Wiki and real Express routes, not a component-only mock.
// Only temporary synthetic credentials/data, a disposable browser and loopback.
import assert from 'node:assert/strict'
import { fork } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import { request } from 'node:http'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import puppeteer from 'puppeteer'
import { preview } from 'vite'
import { generateAdminSecret } from '../server/admin.js'

const base = process.env.VITEPRESS_BASE || '/'
const dir = await mkdtemp(join(tmpdir(), 'wiki-admin-ui-'))
const unlock = generateAdminSecret()
const dummy = 'synthetic-secret-widget-test'
const locked = 'synthetic-environment-id'
const leaks = text => [unlock, dummy, locked].some(secret => text.includes(secret))
const errors = []
let backend, server, browser, port
let rejectNextRefresh = false
let signedOut = false
let leaked = false
const calls = []

const proxy = {
  name: 'admin-local-test-only',
  configurePreviewServer(previewServer) {
    previewServer.middlewares.use((req, res, next) => {
      if (!req.url.startsWith('/api/')) return next()
      if (!req.url.startsWith('/api/admin/')) return res.writeHead(404).end()
      if (rejectNextRefresh && req.url === '/api/admin/overview') {
        rejectNextRefresh = false
        return res.writeHead(503).end()
      }
      const upstream = request({
        host: '127.0.0.1', port, path: req.url, method: req.method, headers: req.headers
      }, response => {
        calls.push([req.method, req.url, response.statusCode])
        signedOut ||= req.method === 'DELETE' && response.statusCode === 204
        const data = []
        response.on('data', chunk => data.push(chunk))
        response.on('end', () => {
          const body = Buffer.concat(data)
          leaked ||= leaks(body.toString())
          res.writeHead(response.statusCode, response.headers).end(body)
        })
      })
      upstream.on('error', () => res.writeHead(503).end())
      req.pipe(upstream)
    })
  }
}

try {
  server = await preview({
    root: 'docs', configFile: false, base, appType: 'mpa', build: { outDir: '.vitepress/dist' },
    plugins: [proxy], preview: { host: '127.0.0.1', port: 0 }
  })
  const origin = 'http://127.0.0.1:' + server.httpServer.address().port
  backend = fork(resolve('server/index.js'), {
    cwd: dir, silent: true, execArgv: ['--import', new URL('../server/fixtures/admin-offline.mjs', import.meta.url).href],
    env: {
      ALLOWED_ORIGIN: origin, ADMIN_DASHBOARD_SECRET: unlock,
      ADMIN_DATA_DB_FILE: join(dir, 'admin.sqlite'), METADATA_CACHE_DB_FILE: join(dir, 'metadata.sqlite'),
      PROFILE_SHARE_DB_FILE: join(dir, 'profiles.sqlite'), FILE_SEARCH_DATA_FILE: join(dir, 'files.json'),
      CACHE_DATA_FILE: join(dir, 'cache.json'), TRAKT_CLIENT_ID: locked
    }
  })
  for (const stream of [backend.stdout, backend.stderr]) {
    stream.on('data', data => { leaked ||= leaks(data.toString()) })
  }
  ;[{ port }] = await Promise.race([
    once(backend, 'message'),
    once(backend, 'exit').then(() => { throw new Error('Temporary backend stopped before startup') })
  ])
  const post = async (path, body) => fetch('http://127.0.0.1:' + port + '/api/' + path, {
    method: 'POST', headers: { 'Content-Type': 'application/json', origin }, body: JSON.stringify(body)
  })
  assert.equal((await post('page-feedback', { helpful: false, page: '/quick-start', title: 'Quick start' })).status, 201)
  assert.equal((await post('setup-doctor/feedback', {
    helpful: false, areaId: 'player', area: 'Player', symptomId: 'audio', symptom: 'No sound',
    platformId: 'tv', platform: 'TV', results: [{ id: 'check', label: 'Check the player' }]
  })).status, 201)
  assert.equal((await post('ai/chat', { messages: [{ user: 'user', content: 'Test' }] })).status, 503)

  browser = await puppeteer.launch({
    headless: 'shell', executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || undefined
  })
  const page = await browser.newPage()
  page.setDefaultTimeout(12_000)
  await page.setViewport({ width: 1440, height: 900 })
  await page.setRequestInterception(true)
  page.on('request', req => {
    const url = new URL(req.url())
    if (url.origin === origin || ['data:', 'blob:'].includes(url.protocol)) return req.continue()
    errors.push('Unexpected off-site request')
    return req.abort()
  })
  page.on('pageerror', () => errors.push('Browser error'))
  page.on('console', message => { leaked ||= leaks(message.text()) })
  const click = selector => page.locator(selector).click()
  const wait = selector => page.waitForSelector(selector, { visible: true })
  const absent = selector => page.waitForSelector(selector, { hidden: true })
  const panel = '.nu-admin[open] #admin-panel'
  const save = '.nu-admin .editor [type=submit]'
  const secret = '#ad-TRAKT_CLIENT_SECRET'
  const login = async mobile => {
    if (mobile) await click('#nd-subnav button[data-search]')
    else {
      await page.keyboard.down('Control')
      await page.keyboard.press('k')
      await page.keyboard.up('Control')
    }
    await wait('.wiki-search[open] input')
    await page.keyboard.sendCharacter(unlock)
    await page.keyboard.press('Enter')
    await wait(panel)
  }
  const checkPrivate = async () => {
    assert.equal(leaked, false, 'Credential in server response or console')
    const visible = await page.evaluate(() => JSON.stringify([
      location.href, document.body.innerHTML, localStorage, sessionStorage, document.cookie
    ]))
    assert.equal(leaks(visible), false, 'Credential in DOM, cookie, storage or URL')
    assert.doesNotMatch(visible, /nuvio_admin=/)
  }

  await page.goto(origin + base, { waitUntil: 'networkidle2' })
  await login(false)
  assert.deepEqual(calls.slice(0, 2), [['POST','/api/admin/session',201],['GET','/api/admin/overview',200]])
  await checkPrivate()
  await click('.nu-admin .ad-live')
  await wait('.nu-admin .ad-live.paused')
  await click('.nu-admin [aria-label="Chart: Error rate"]')
  await wait('.nu-admin [aria-label="Chart: Error rate"][aria-pressed=true]')
  await click('.nu-admin .ad-heading button:first-child')
  await wait('.nu-admin .canvas input[max="59"]')
  await page.focus('.nu-admin .canvas input')
  await page.keyboard.press('ArrowLeft')
  await wait('.nu-admin .readout')
  await page.keyboard.press('Escape')
  await absent('.nu-admin .readout')
  await click('.nu-admin .attention ::-p-text(server error)')
  await wait('.nu-admin [aria-label="Response status"]')
  assert.equal(await page.$eval('.nu-admin [aria-label="Response status"]', el => el.value), '5xx')
  await click('#admin-tab-feedback')
  await wait('.nu-admin table[aria-label="Wiki pages"]')
  await click('.nu-admin [aria-label="Feedback source"] button:last-child')
  await click('.nu-admin details summary')
  assert.match(await page.$eval('.nu-admin details[open]', el => el.innerText), /Check the player/)
  await page.focus('#admin-tab-logs')
  await page.keyboard.press('ArrowDown')
  await wait('.nu-admin .rotation')
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'admin-tab-keys')
  await click('.nu-admin [data-service=trakt]')
  await wait(secret)
  assert.equal(await page.$('#ad-TRAKT_CLIENT_ID'), null)
  await page.type(secret, 'contains whitespace')
  await click(save)
  await wait('#key-message[role=alert]')
  assert.equal(calls.some(([, path]) => path.endsWith('credentials')), false)
  await page.keyboard.press('Escape')
  await wait(secret)
  assert.equal(await page.$eval(secret, field => field.value), '')

  for (const suffix of ['-first','-replacement']) {
    await page.type(secret, dummy + suffix)
    await click(save)
    await wait('#key-message[role=status]')
    await page.waitForFunction(() => document.querySelector('[data-service=trakt] small')?.textContent === 'Configured'
      && document.querySelector('#admin-panel')?.getAttribute('aria-busy') === 'false')
    assert.equal(await page.$eval(secret, el => el.value), '')
    await checkPrivate()
  }
  await click('.nu-admin [aria-label="Remove Client secret"]')
  await click(save)
  await wait('.nu-admin .confirmation')
  await page.keyboard.press('Escape')
  await absent('.nu-admin .confirmation')
  assert.equal(calls.filter(([, path]) => path.endsWith('credentials')).length, 2)
  await click(save)
  await click('.nu-admin .confirmation .tool-btn--danger')
  await page.waitForFunction(() => document.querySelector('[data-service=trakt] small')?.textContent === 'Incomplete')
  assert.equal(calls.filter(([, path, code]) => path.endsWith('credentials') && code === 200).length, 3)

  rejectNextRefresh = true
  await click('.nu-admin [aria-label="Refresh dashboard"]')
  await wait('.nu-admin .ad-body > .ad-notice[role=alert]')
  await click('.nu-admin .ad-body > .ad-notice button')
  await absent('.nu-admin .ad-body > .ad-notice')
  await page.type(secret, dummy)
  const status = await page.evaluate(async () => (await fetch('/api/admin/session', { method:'DELETE' })).status)
  assert.equal(status, 204)
  await click('.nu-admin [aria-label="Refresh dashboard"]')
  await wait('.nu-admin .ad-blank')
  await absent(panel)
  assert.equal(await page.$(secret), null)
  await page.keyboard.press('Escape')
  await absent('.nu-admin')
  await checkPrivate()

  signedOut = false
  await page.setViewport({ width: 360, height: 780, isMobile: true, hasTouch: true })
  await page.goto(origin + base + 'overview', { waitUntil: 'networkidle2' })
  await login(true)
  for (const key of ['traffic', 'feedback', 'knowledge', 'system', 'logs', 'keys']) {
    await page.select('.nu-admin .ad-small-nav select', key)
    await page.waitForFunction(key => document.querySelector('#admin-tab-' + key)?.hasAttribute('aria-current'), {}, key)
    assert.equal(await page.$eval(panel, el => el.scrollWidth <= el.clientWidth + 1), true, key + ' horizontal overflow')
  }
  await absent('.nu-admin .providers')
  await page.select('.nu-admin .key-small select', 'trakt')
  await wait(secret)
  await page.type(secret, dummy + '-mobile')
  await click(save)
  await wait('#key-message[role=status]')
  await checkPrivate()
  await click('.nu-admin .ad-small-signout')
  await absent('.nu-admin')
  assert.equal(signedOut, true)
  assert.deepEqual(errors, [])
  assert.equal(leaked, false)
  console.log('✓ Search unlock, real sessions, metrics, drill-downs, admin key changes, locked fields, privacy, error recovery, expiry and mobile sign-out')
} finally {
  if (browser) await browser.close()
  if (backend && backend.exitCode == null && backend.signalCode == null) {
    const closed = once(backend, 'close')
    backend.kill()
    await closed
  }
  if (server) await server.close()
  await rm(dir, { recursive: true, force: true })
}
