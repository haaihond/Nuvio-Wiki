import { createElement } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import type { PageData, SiteData } from 'vitepress'
import { Notebook } from './Notebook'
import type { WikiBridge } from './wiki-context'

// Load only the requested public guide. No scraping of the live page (which
// may contain private input in an embedded tool), remote requests, or API keys.
const guides = import.meta.glob<string>([
  '/**/*.md', '!/public/**', '!/tools/**', '!/setup/**', '!/status.md', '!/tools.md'
], { query: '?raw', import: 'default' })

async function readMarkdown(path: string) {
  const source = await guides['/' + path]?.()
  if (typeof source !== 'string') throw new Error('Guide source unavailable')
  return source.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '')
    .replace(/<NuvioQuickstart\s*\/>/g, '[Quickstart](/tools#quickstart)')
    .replace(/<P2PGenerator\s*\/>/g, '[P2P Setup Generator](/tools#p2p)')
    .replace(/<NuvioTraktBridge\s*\/>/g, '[Sync Bridge](/tools#sync-bridge)')
}

export function mountNotebook(page: PageData, site: SiteData, controls: Omit<WikiBridge, 'attach' | 'readMarkdown'>) {
  const article = document.getElementById('app')!
  const existing = document.getElementById('wiki-notebook')
  const host = existing ?? document.createElement('div')
  if (!existing) {
    // The development server serves an empty, unwrapped #app.
    host.id = 'wiki-notebook'
    article.before(host)
  }
  const attach: WikiBridge['attach'] = slot => {
    if (slot && article.parentElement !== slot) slot.append(article)
  }
  function view(page: PageData, site: SiteData, dark: boolean) {
    return createElement(Notebook, { page, site, bridge: { ...controls, dark, attach, readMarkdown } })
  }
  const initial = view(page, site, controls.dark)
  const root = existing ? hydrateRoot(host, initial) : createRoot(host)
  if (!existing) root.render(initial)
  return {
    render: (page: PageData, site: SiteData, dark: boolean) => root.render(view(page, site, dark)),
    dispose() {
      host.before(article)
      root.unmount()
      host.remove()
    }
  }
}
