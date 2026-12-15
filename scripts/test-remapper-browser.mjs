// Production bundle and real ZIP reader. No live accounts, browser profile,
// service credentials, or network access outside the loopback preview.
import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { zipSync, strToU8 } from 'fflate'
import puppeteer from 'puppeteer'
import { preview } from 'vite'

const base = process.env.VITEPRESS_BASE || '/'
const server = await preview({
  root: 'docs', configFile: false, base, appType: 'mpa', build: { outDir: '.vitepress/dist' },
  preview: { host: '127.0.0.1', port: 0 }
})
const origin = 'http://127.0.0.1:' + server.httpServer.address().port
const temp = await mkdtemp(join(tmpdir(), 'bridge-remapper-'))
const archive = join(temp, 'Sample library.zip')
const json = x => strToU8(JSON.stringify(x))
const watched_at = '2026-03-01T10:00:00Z'
const show = { title: 'Moonlit Station', year: 2024, ids: { trakt: 73 } }
const film = { title: 'Northbound', year: 2025, ids: { imdb: 'tt9351' } }
await writeFile(archive, zipSync({
  'watched/history-1.json': json([
    { type: 'episode', watched_at, show, episode: { season: 2, number: 2, ids: { trakt: 777 } } },
    { type: 'movie', watched_at, movie: { title: 'The Last Postcard', ids: { trakt: 501 } } }
  ]),
  'playback.json': json([
    { type: 'episode', paused_at: watched_at, progress: 50, show, episode: { season: 2, number: 3, runtime: 24 } }
  ]),
  'lists/watchlist.json': json([{ type: 'movie', listed_at: watched_at, movie: film }])
}))

let browser
const faults = []
const button = '.bridge-actions button:not(.tool-btn--quiet):not(.tool-btn--primary)'
const sync = '.bridge-actions button.tool-btn--primary'
const click = (p, s) => p.locator(s).click()

async function check({ width, enabled = true, stale = false, nl = false }) {
  const page = await browser.newPage()
  const touch = width < 600
  const calls = []
  const writes = []
  let revision = 2
  page.setDefaultTimeout(15000)
  await page.setViewport({ width, height: touch ? 850 : 1000, isMobile: touch, hasTouch: touch })
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }])
  await page.setRequestInterception(true)
  page.on('pageerror', e => faults.push(e.message))
  page.on('request', async req => {
    const url = new URL(req.url())
    const path = decodeURIComponent(url.pathname)
    if (['blob:', 'data:'].includes(url.protocol)) return req.continue()
    if (url.origin === origin && !path.includes('/api/')) return req.continue()
    const headers = {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': req.headers()['access-control-request-headers'] || '*'
    }
    const respond = payload => req.respond({ status: 200, headers, contentType: 'application/json', body: JSON.stringify(payload) })
    if (req.method() === 'OPTIONS') return req.respond({ status: 204, headers })
    if (req.resourceType() === 'image') return req.respond({ status: 204, headers })
    const body = req.postData()
    if (url.origin === origin && path === '/api/trakt/remapper') {
      calls.push(req.method())
      if (!body) return respond(enabled ? { enabled, revision } : { enabled: false })
      if (/token|password|email|profile|Moonlit|progress|date|private|watched/i.test(body)) faults.push('Non-ID data sent to Remapper')
      const data = JSON.parse(body)
      if (data.target !== 'nuvio') faults.push('Wrong destination')
      return respond({ revision, results: data.sources.map(source => {
        if (source.id === '501') return { status: 'not_found' }
        if (source.id === 'tt9351') return { status: 'resolved', contentId: 'tt9351', videoId: 'tt9351', expiry: null }
        const episode = source.id === '777' ? 14 : source.episode + 12
        return { status: 'resolved', contentId: 'kitsu:123', videoId: 'kitsu:123:' + episode, expiry: null }
      }) })
    }
    if (path === '/auth/v1/token') return respond({ access_token: 'synthetic', expires_in: 3600, user: { id: 'demo' } })
    if (path === '/rest/v1/rpc/sync_pull_profiles') return respond([{ profile_index: 1, name: 'Home' }])
    if (path.startsWith('/rest/v1/rpc/sync_pull_')) return respond([])
    if (path === '/rest/v1/addons') return respond([{ url: 'https://catalog.example.test/manifest.json', enabled: true }])
    if (url.hostname === 'catalog.example.test' && path === '/manifest.json') return respond({ resources: ['meta'] })
    if (url.hostname === 'catalog.example.test' && path === '/meta/anime/kitsu:123.json') {
      return respond({ meta: { id: 'kitsu:123', videos: [14, 15].map(n => ({
        id: 'kitsu:123:' + n, season: 1, episode: n, title: n === 14 ? 'Daybreak' : 'The crossing'
      })) } })
    }
    if (path.startsWith('/rest/v1/rpc/sync_push_')) {
      writes.push([path.split('/').pop(), JSON.parse(body)])
      return respond([])
    }
    faults.push('Unexpected request: ' + path)
    return req.abort()
  })
  const route = nl ? 'nl/integrations/tmdb-mdblist-trakt' : 'tools#sync-bridge'
  await page.goto(origin + base + route, { waitUntil: 'networkidle2' })
  if (nl) await click(page, '.bridge-toggle')
  await page.waitForSelector('.matching summary', { visible: true })
  assert.deepEqual(calls, [], 'Default matching must not contact Remapper')
  await click(page, '.matching summary')
  if (!enabled) {
    await page.waitForFunction(() => /niet ingesteld|not configured/.test(document.querySelector('.matching').innerText))
    assert.ok(await page.$eval('.matching input', el => el.disabled && !el.checked))
    assert.deepEqual(calls, ['GET'])
    await page.close()
    return
  }
  await page.waitForSelector('.matching input:enabled')
  await (await page.$('.file-picker input')).uploadFile(archive)
  await page.locator('.credential-form input[type=email]').fill('demo@example.test')
  await page.locator('.credential-form input[type=password]').fill('synthetic')
  await click(page, '.credential-form button')
  await page.waitForSelector(sync + ':enabled')
  await click(page, '.matching input')
  assert.ok(await page.$eval(sync, el => el.disabled))
  assert.deepEqual(calls, ['GET'], 'No IDs until the user previews')
  await click(page, button)
  await page.waitForSelector('.preview-table tbody tr', { visible: true })
  const summary = await page.$eval('.preview-table', el => el.innerText)
  assert.match(summary, /S02E02 → S01E14/)
  assert.match(summary, /S02E03 → S01E15/)
  assert.match(summary, /kitsu:123:14/)
  assert.match(summary, /kitsu:123:15/)
  assert.match(summary, /No matching identity/)
  assert.match(summary, /tt9351/)
  assert.deepEqual(writes, [])
  assert.deepEqual(calls, ['GET', 'POST'])
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  assert.ok(await page.$eval('.preview-scroll', el => el.scrollWidth <= el.clientWidth + 1))
  assert.ok(await page.$eval(sync, el => !el.disabled))
  if (stale) revision++
  await click(page, sync)
  await page.waitForSelector('dialog[open] .tool-btn')
  if (stale) {
    await page.waitForFunction(() => /changed or expired/.test(document.querySelector('dialog').innerText))
    assert.deepEqual(writes, [])
  } else {
    assert.equal(writes.length, 3)
    const rpc = Object.fromEntries(writes)
    const watched = rpc.sync_push_watched_items.p_items
    const progress = rpc.sync_push_watch_progress.p_entries
    assert.deepEqual(watched.map(item => [item.content_id, item.season, item.episode]), [['kitsu:123', 1, 14]])
    assert.deepEqual(progress.map(item => [item.content_id, item.video_id, item.season, item.episode]),
      [['kitsu:123', 'kitsu:123:15', 1, 15]])
    assert.deepEqual(rpc.sync_push_library_items.p_items.map(item => item.content_id), ['tt9351'])
  }
  await page.close()
}

try {
  browser = await puppeteer.launch({ headless: 'shell' })
  await check({ width: 1440 })
  await check({ width: 390, stale: true })
  await check({ width: 320, enabled: false, nl: true })
  assert.deepEqual(faults, [])
  console.log('✓ Sync Bridge: disabled, opt-in, ZIP preview, exact Kitsu writes and stale-review protection')
} finally {
  await browser?.close()
  await server.close()
  await rm(temp, { recursive: true, force: true })
}
