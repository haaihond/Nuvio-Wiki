/**
 * Adapted from coollabsio/coolify-docs src/lib/docs/{docs-layout-tabs,page-tree}.
 * Copyright 2025 Andras Bacsai, Apache-2.0. Modified for Nuvio's generated
 * VitePress trees, translated guides, public tool hashes and base paths.
 */
import * as React from 'react'
import type { DefaultTheme, SiteData } from 'vitepress'
import type { Item, Node, Root } from 'fumadocs-core/page-tree'
import type { LayoutTab } from 'fumadocs-ui/layouts/shared'
import { Office } from 'reicon-react/icons/Office'
import { Rocket } from 'reicon-react/icons/Rocket'
import { BookOpen } from 'reicon-react/icons/BookOpen'
import { StarFall3 } from 'reicon-react/icons/StarFall3'
import { Plug2 } from 'reicon-react/icons/Plug2'
import { Settings } from 'reicon-react/icons/Settings'
import { MonitorPhone } from 'reicon-react/icons/MonitorPhone'
import { MedalStars } from 'reicon-react/icons/MedalStars'
import { Activity2 } from 'reicon-react/icons/Activity2'
import { MessageQuestion2 } from 'reicon-react/icons/MessageQuestion2'
import { Link3 } from 'reicon-react/icons/Link3'
import { DocumentText2 } from 'reicon-react/icons/DocumentText2'
import { Tag } from 'reicon-react/icons/Tag'
import { ArrowSwapHorizontal2 } from 'reicon-react/icons/ArrowSwapHorizontal2'
import { Profile2user2 } from 'reicon-react/icons/Profile2user2'
import { CloudConnection2 } from 'reicon-react/icons/CloudConnection2'
import { Puzzle } from 'reicon-react/icons/Puzzle'
import { ArrowRight } from 'reicon-react/icons/ArrowRight'
import { tools, type ToolId } from '../toolCatalog'
import { siteRoutes as routes } from '../../routes.mts'

type Link = DefaultTheme.SidebarItem
type Icon = typeof Rocket
type Group = { title: string; icon: Icon; url: string; children: Node[] }
const toolIcons: Record<ToolId, Icon> = {
  quickstart: Rocket, p2p: CloudConnection2, 'badge-editor': Tag, 'sync-bridge': ArrowSwapHorizontal2,
  'stremio-migration': ArrowRight, 'configuration-profiles': Settings, 'profile-transfer': Profile2user2
}

export function normalize(url: string) {
  return url.length > 1 ? url.replace(/\/$/, '') : url
}

function page(name: string, url: string, Icon?: Icon): Item {
  return { type: 'page', name, url: normalize(url), icon: Icon && <Icon weight="Filled" className="size-4.5 shrink-0" aria-hidden /> }
}

function label(name: string): Node {
  return { type: 'separator', name }
}

function createDocsLayoutTabs(groups: Group[], active: Group, pathname: string): LayoutTab[] {
  return groups.map(group => {
    const { title, url, icon: Icon } = group
    return {
      title, url,
      // Cross-links in the tree are not additional owners of the page.
      urls: new Set(group === active ? [pathname] : []),
      icon: <Icon weight="Filled" className="size-5 text-fd-muted-foreground" aria-hidden />,
      props: { 'aria-current': group === active ? 'page' : undefined }
    }
  })
}

/** Only feed the current section into Notebook, as Coolify does for its home
 * tree. Full URLs (including the configured base) keep middle-click and
 * static navigation working without a second client router. */
export function navigation(site: SiteData, pathname: string) {
  const nl = site.localeIndex === 'nl'
  const root = site.base + (nl ? 'nl/' : '')
  const href = (path: string) => root + path.slice(1)
  const english = (path: string) => site.base + path.slice(1)
  const sidebar = site.themeConfig.sidebar as Link[]
  const allLinks: Link[] = []
  function collect(list: Link[]) {
    for (const link of list) {
      if (link.link) allLinks.push(link)
      if (link.items) collect(link.items)
    }
  }
  collect(sidebar)
  const doc = (path: string, Icon?: Icon, name?: string) =>
    page(name ?? allLinks.find(link => link.link === normalize(path))?.text ?? path, href(path), Icon)
  const home: Group = {
    title: nl ? 'Start' : 'Home', url: root, icon: Office,
    children: [
      label(nl ? 'Aan de slag' : 'Get started'),
      doc(routes.quickStart, Rocket, nl ? 'Snel aan de slag' : 'Quick start'),
      doc(routes.overview, BookOpen, nl ? 'Overzicht' : 'Overview'),
      doc(routes.features, StarFall3),
      label(nl ? 'Handleidingen' : 'Guides'),
      doc(routes.installation, MonitorPhone, nl ? 'Installatie' : 'Installation'),
      doc(routes.integrations, Plug2, nl ? 'Integraties' : 'Integrations'),
      doc(routes.settings, Settings, nl ? 'Instellingen' : 'Settings'),
      page('Tools', english(routes.tools), Puzzle),
      label(nl ? 'Hulp en bronnen' : 'Help & resources'),
      page('Setup Doctor', english(routes.setupDoctor), MedalStars),
      doc(routes.troubleshooting, MessageQuestion2, nl ? 'Problemen oplossen' : 'Troubleshooting'),
      doc(routes.faq, MessageQuestion2), doc(routes.glossary, DocumentText2, nl ? 'Begrippenlijst' : 'Glossary'),
      page(nl ? 'Servicestatus' : 'Service status', english(routes.status), Activity2),
      doc(routes.officialLinks, Link3, nl ? 'Officiële links' : 'Official links')
    ]
  }
  const groups = [home]
  const guides: [string, string, Icon][] = [
    [routes.installation, nl ? 'Installatie' : 'Installation', MonitorPhone],
    [routes.integrations, nl ? 'Integraties' : 'Integrations', Plug2],
    [routes.settings, nl ? 'Instellingen' : 'Settings', Settings]
  ]
  for (const [path, title, icon] of guides) {
    const section = sidebar.find(link => link.link === normalize(path))
    if (!section?.items?.length) continue
    groups.push({
      title, icon, url: href(path),
      children: [
        label(title), doc(path, undefined, nl ? 'Overzicht' : 'Overview'),
        ...section.items.map(link => doc(link.link!, undefined,
          link.text?.replace(/ (Installation|Installatie)$/, ''))),
        label(nl ? 'Verder lezen' : 'Related'),
        ...guides.filter(([other]) => other !== path).map(([other, name, Icon]) => doc(other, Icon, name)),
        page('Tools', english(routes.tools), Puzzle)
      ]
    })
  }
  const toolPages: Node[] = [page('All tools', english(routes.tools), Puzzle)]
  let current = ''
  for (const tool of tools) {
    if (current !== tool.group) toolPages.push(label(current = tool.group))
    toolPages.push(page(tool.name, english(routes.tools) + '#' + tool.id, toolIcons[tool.id]))
  }
  toolPages.push(label('Help & resources'), page('Setup Doctor', english(routes.setupDoctor), MedalStars),
    page('Open a shared setup', english(routes.configurationProfiles), Link3),
    page('Service status', english(routes.status), Activity2))
  groups.push({ title: 'Tools', url: english(routes.tools), icon: Puzzle, children: toolPages })

  // Choose the owning section, never the first group that cross-links it.
  const active = groups.slice(1).find(group => {
    const base = normalize(group.url)
    return pathname === base || pathname.startsWith(base + '/') || pathname.startsWith(base + '#') ||
      (group.title === 'Tools' && [routes.configurationProfiles, routes.status].some(path => pathname === normalize(english(path))))
  }) ?? home

  // Keep the switcher unambiguous when sidebar sections cross-link.
  const tabs = createDocsLayoutTabs(groups, active, pathname)
  const tree: Root = { $id: root + active.title, name: active.title, children: active.children }
  const ordered = allLinks.map(link => doc(link.link!))
  const index = ordered.findIndex(item => item.url === pathname)
  const footer = index < 0 ? undefined : { previous: ordered[index - 1], next: ordered[index + 1] }
  return { tree, tabs, footer, root }
}
