// Run the actual VitePress development server, not a path-normalizing browser
// stub. Reserve the backend's loopback port before sending any test requests.
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { createServer as createWiki } from 'vitepress'
import puppeteer from 'puppeteer'
import { createDefaultConfigurationProfile } from '../docs/.vitepress/theme/components/configurationProfiles.ts'

const seen = []
const backend = createServer((request, response) => {
  const url = new URL(request.url, 'http://localhost:3001')
  seen.push(url.pathname)
  response.setHeader('Content-Type', 'application/json')
  if (url.pathname === '/api/status') {
    response.end(JSON.stringify({
      provider: url.searchParams.get('provider'), updatedAt: new Date().toISOString(),
      partial: false, services: [], notices: [], summary: { total: 0 },
      source: { label: 'Loopback fixture', url: url.origin }
    }))
  } else if (url.pathname === '/api/setup-profiles/ABC234') {
    response.end(JSON.stringify({ profile: createDefaultConfigurationProfile('Loopback profile') }))
  } else {
    response.end(JSON.stringify({ path: request.url, host: request.headers.host }))
  }
})

process.env.VITEPRESS_BASE = '/wiki/'
let wiki
let browser
try {
  backend.listen(3001, 'localhost')
  await once(backend, 'listening')
  wiki = await createWiki('docs', { host: '127.0.0.1', port: 0, hmr: false })
  await wiki.listen()
  const origin = 'http://127.0.0.1:' + wiki.httpServer.address().port
  // Probe only local backend routes. Do not exercise the third-party
  // AIOStreams proxy, sign in, or send account or provider data.
  for (const service of ['ai', 'admin', 'penguplay', 'page-feedback', 'setup-doctor', 'trakt', 'simkl']) {
    const path = '/api/' + service + '/fixture?check=1'
    const response = await fetch(origin + path)
    assert.equal(response.status, 200)
    const result = await response.json()
    assert.equal(result.path, path)
    if (['trakt', 'simkl'].includes(service)) assert.equal(result.host, new URL(origin).host)
  }
  browser = await puppeteer.launch({ headless: 'shell' })
  const page = await browser.newPage()
  page.setDefaultTimeout(60000)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.setRequestInterception(true)
  page.on('request', request => {
    const url = new URL(request.url())
    if (url.origin !== origin && !['data:', 'blob:'].includes(url.protocol)) return request.abort()
    if (url.pathname.startsWith('/api/aiostreams')) return request.abort()
    return request.continue()
  })
  await page.goto(origin + '/wiki/status')
  await page.waitForSelector('.status-page time')
  await page.goto(origin + '/wiki/setup/ABC234')
  await page.waitForFunction(() => document.querySelector('.profile-tool')?.textContent.includes('Loopback profile'))
  assert.equal(page.url(), origin + '/wiki/setup/?code=ABC234')
  assert.ok(seen.includes('/api/status'))
  assert.ok(seen.includes('/api/setup-profiles/ABC234'))
  assert.deepEqual(errors, [])
  console.log('✓ /wiki/ status and setup use the real root /api proxy; callback Host and query strings preserved')
} finally {
  await browser?.close()
  await wiki?.close()
  backend.close()
  backend.closeAllConnections()
}
