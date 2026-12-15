/**
 * Coolify Docs notebook layout, adapted from src/routes/$.tsx and __root.tsx.
 * Copyright 2025 Andras Bacsai (Apache-2.0). Changes: use VitePress as the
 * router/content host, connect wiki search and locale data, omit ads and stats.
 */
import * as React from 'react'
import { use, useEffect, useMemo, useState } from 'react'
import type { DefaultTheme, PageData, SiteData } from 'vitepress'
import { FrameworkProvider, type Framework } from 'fumadocs-core/framework'
import { RootProvider } from 'fumadocs-ui/provider/base'
import type { I18nProviderProps } from 'fumadocs-ui/contexts/i18n'
import { useSearchContext, type SharedProps } from 'fumadocs-ui/contexts/search'
import { DocsLayout } from 'fumadocs-ui/layouts/notebook'
import { DocsBody, DocsPage } from 'fumadocs-ui/layouts/notebook/page'
import { useSidebar } from 'fumadocs-ui/layouts/notebook/slots/sidebar'
import { PageActions } from './page-actions'
import { baseOptions } from './layout.shared'
import { MobileDrawerHeaderActions } from './mobile-header-controls'
import { WikiContext, prerenderBridge, type WikiBridge } from './wiki-context'
import { navigation, normalize } from './navigation'
import { WikiHome, homeHeadings } from './home'
import { toolFromHash } from '../toolCatalog'
import { wikiLocales } from '../../i18n/locales.mts'

function SearchModifier() {
  const [modifier, setModifier] = useState('Ctrl')
  useEffect(() => {
    if (/Macintosh|iPhone|iPad|iPod/.test(navigator.userAgent)) setModifier('⌘')
  }, [])
  return modifier
}

const hotKey = [
  { key: (event: KeyboardEvent) => event.ctrlKey || event.metaKey, display: <SearchModifier /> },
  { key: 'k', display: 'K' }
]

function SearchDialog(state: SharedProps) {
  const { search } = use(WikiContext)
  useEffect(() => search(state), [search, state.open, state.onOpenChange])
  return null
}

type LinkProps = React.ComponentProps<NonNullable<Framework['Link']>> & { 'data-active'?: boolean }
function WikiLink({ href, prefetch: _, ...props }: LinkProps) {
  // Notebook normalizes folder URLs, but VitePress emits /folder/index.html.
  const path = href?.replace(/\/(nl|installation|settings|integrations|setup)$/, '/$1/')
  return <a href={path} aria-current={props['data-active'] === true ? 'page' : undefined} {...props} />
}

function DrawerAccessibility() {
  const { open, setOpen, mode } = useSidebar()
  const { open: searching } = useSearchContext()
  useEffect(() => {
    if (!open) return
    if (mode !== 'drawer' || searching) {
      setOpen(false)
      return
    }
    const drawer = document.getElementById('nd-sidebar-mobile')
    if (!drawer) return
    const trigger = document.querySelector<HTMLElement>('#nd-subnav [data-mobile-sidebar-toggle]')
    const focusable = () => [...drawer.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), [tabindex="0"]')]
      .filter(el => el.getClientRects().length > 0 && el.tabIndex >= 0)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    // Fumadocs renders the drawer as an aside, not a dialog. Keep its
    // semantics and remove the background from the focus and reading order.
    const background = [...document.querySelectorAll<HTMLElement>(
      '#nd-subnav, #nd-page, #nd-toc, [data-toc-popover], .skip-to-doc'
    )].filter(element => !element.inert)
    background.forEach(element => { element.inert = true })
    // Radix Presence can keep the drawer hidden for the first paint. Moving
    // focus too early would leave it on the inert header or document body.
    let focusFrame = 0
    function focusDrawer() {
      if (!drawer || drawer.dataset.state !== 'open') return
      if (getComputedStyle(drawer).visibility !== 'visible') {
        focusFrame = requestAnimationFrame(focusDrawer)
      } else if (!drawer.contains(document.activeElement)) {
        drawer.querySelector<HTMLElement>('[data-mobile-sidebar-toggle]')?.focus({ preventScroll: true })
      }
    }
    focusDrawer()
    function follow(event: MouseEvent) {
      if (event.target instanceof Element && event.target.closest('a[href]:not([target])')) setOpen(false)
    }
    drawer.addEventListener('click', follow)
    function keys(event: KeyboardEvent) {
      // Let the Radix section / language popover handle its own keys.
      if (event.defaultPrevented || document.querySelector('[data-radix-popper-content-wrapper] [data-state="open"]')) return
      if (event.key === 'Escape') {
        event.preventDefault()
        setOpen(false)
      } else if (event.key === 'Tab') {
        const elements = focusable()
        const [first] = elements
        const last = elements.at(-1)
        if (!drawer?.contains(document.activeElement) ||
            document.activeElement === (event.shiftKey ? first : last)) {
          event.preventDefault()
          ;(event.shiftKey ? last : first)?.focus()
        }
      }
    }
    window.addEventListener('keydown', keys)
    return () => {
      cancelAnimationFrame(focusFrame)
      drawer.removeEventListener('click', follow)
      window.removeEventListener('keydown', keys)
      document.body.style.overflow = previous
      background.forEach(element => { element.inert = false })
      if (drawer.contains(document.activeElement) || document.activeElement === document.body) {
        trigger?.focus({ preventScroll: true })
      }
    }
  }, [open, mode, setOpen, searching])
  return null
}

function headings(headers: PageData['headers']): { title: string; depth: number; url: string }[] {
  return headers.flatMap(header => [
    { title: header.title, depth: header.level, url: '#' + header.slug },
    ...headings(header.children ?? [])
  ])
}

function hasGuide(links: DefaultTheme.SidebarItem[], pathname: string): boolean {
  return links.some(item => item.link === pathname || hasGuide(item.items ?? [], pathname))
}

// Keep a constant opaque slot. Reassigning even an empty innerHTML on a
// navigation would erase VitePress's mounted app (and any unsaved tool data).
const emptySlot = { __html: '' }
const ArticleSlot = React.memo(function ArticleSlot({ attach }: Pick<WikiBridge, 'attach'>) {
  return <div id="wiki-document" ref={attach} suppressHydrationWarning dangerouslySetInnerHTML={emptySlot} />
})

type Props = { page: PageData; site: SiteData; bridge?: WikiBridge }

export function Notebook({ page, site, bridge = prerenderBridge }: Props) {
  const [hash, setHash] = useState('')
  const nl = site.localeIndex === 'nl'
  const home = page.frontmatter.layout === 'home'
  const full = page.frontmatter.aside === false || page.isNotFound
  const path = page.relativePath.replace(/(^|\/)index\.md$/, '$1').replace(/\.md$/, '')
  const tool = path === 'tools' && toolFromHash(hash)
  const pathname = normalize(site.base + path) + (tool ? '#' + tool.id : '')
  useEffect(() => {
    const update = () => setHash(location.hash)
    update()
    window.addEventListener('hashchange', update)
    window.addEventListener('popstate', update)
    return () => {
      window.removeEventListener('hashchange', update)
      window.removeEventListener('popstate', update)
    }
  }, [path])
  const { tabs, tree, root, footer } = useMemo(() => navigation(site, pathname), [site, pathname])
  const layoutOptions = baseOptions(site.base, root)
  const toc = useMemo(() => home ? homeHeadings(nl) : headings(page.headers ?? []), [page, home, nl])
  useEffect(() => {
    // The popover already lives in a labelled navigation landmark, so its
    // header should not become a second site banner on narrow screens.
    document.querySelector('[data-toc-popover] > header')?.setAttribute('role', 'presentation')
  }, [page])
  const pageActions = <PageActions key={path} path={page.relativePath} nl={nl} home={home} />
  const outline = { enabled: !full && toc.length > 0, style: 'clerk' as const, footer: pageActions,
    container: { role: 'navigation', 'aria-label': nl ? 'Op deze pagina' : 'On this page' }
  }
  const i18n: Omit<I18nProviderProps, 'children'> = {
    locale: site.localeIndex,
    locales: wikiLocales.map(locale => ({ name: locale.label, locale: locale.key })),
    translations: nl ? {
      search: 'Zoeken of AI vragen', toc: 'Op deze pagina', nextPage: 'Volgende pagina', previousPage: 'Vorige pagina',
      chooseLanguage: 'Taal kiezen', editOnGithub: 'Bewerk op GitHub'
    } : { search: 'Search or ask AI' },
    onLocaleChange(locale: string) {
      if (locale === site.localeIndex) return
      const relative = path.replace(/^nl\//, '')
      // Some guides and utility pages have no translated counterpart.
      const pages = site.locales[locale]?.themeConfig?.sidebar as DefaultTheme.SidebarItem[] | undefined
      const target = !pages || hasGuide(pages, normalize('/' + relative)) ? relative : ''
      bridge.push(site.base + (locale === 'root' ? '' : locale + '/') + target)
    }
  }
  return (
    <WikiContext value={bridge}>
      <FrameworkProvider Link={WikiLink} usePathname={() => pathname} useParams={() => ({})}
        useRouter={() => ({ push: bridge.push, refresh: () => location.reload() })}>
        <RootProvider theme={{ enabled: false }} i18n={i18n} search={{ SearchDialog, preload: false, hotKey }}>
          <a className="skip-to-doc vp-raw" href="#nd-page" onClick={event => {
            // The hash is also the active tool's bookmark. Don't overwrite it.
            event.preventDefault()
            document.getElementById('nd-page')?.focus({ preventScroll: true })
            window.scrollTo(0, 0)
          }}>{nl ? 'Naar de inhoud' : 'Skip to content'}</a>
          <DocsLayout {...layoutOptions} tree={tree} tabs={tabs}
            nav={{ ...layoutOptions.nav, mode: 'top' }}
            containerProps={{ className: full ? 'wiki-workspace' : undefined }}
            sidebar={{ banner: <MobileDrawerHeaderActions />, 'aria-label': nl ? 'Documentatie' : 'Documentation' }}>
            <DrawerAccessibility />
            <DocsPage full={!!full} role="main" tabIndex={-1} toc={toc}
              breadcrumb={{ enabled: false }} footer={{ enabled: !full && !home, items: footer }}
              tableOfContent={outline} tableOfContentPopover={outline}>
              <DocsBody className="min-w-0">
                {home && <WikiHome nl={nl} root={root} base={site.base} />}
                <ArticleSlot attach={bridge.attach} />
                {!outline.enabled && !full && pageActions}
              </DocsBody>
            </DocsPage>
          </DocsLayout>
        </RootProvider>
      </FrameworkProvider>
    </WikiContext>
  )
}
