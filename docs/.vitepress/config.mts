import { defineConfig, type DefaultTheme } from 'vitepress'
import { decodeHTMLStrict } from 'entities/decode'
import { generateSidebar } from 'vitepress-sidebar'
import tailwindcss from '@tailwindcss/vite'
import { wrapNotebook } from './theme/coolify/prerender'
import {
  englishLocale,
  localeRoot,
  wikiLocales,
  type WikiLocale
} from './i18n/locales.mts'
import { mermaidDiagrams } from './markdown/mermaidDiagrams.mts'
import { platformBadges } from './markdown/platformBadges.mts'
import { validateSiteRoutes, writeLegacyRedirects } from './routeSafety.mts'
import { siteRoutes } from './routes.mts'

const base = process.env.VITEPRESS_BASE || '/'

validateSiteRoutes()

function cleanSidebarLinks(items: any[] | undefined) {
  if (!items) return
  for (const item of items) {
    if (item.text) {
      item.text = item.text.replace(/\[[^\]]*\]/g, '').trim()
    }
    if (item.link) {
      let link = item.link
      if (!link.startsWith('/')) {
        link = '/' + link
      }
      if (link.endsWith('/index.md')) {
        link = link.slice(0, -'/index.md'.length)
      } else if (link.endsWith('.md')) {
        link = link.slice(0, -3)
      } else if (link === 'index.md' || link === '/index.md') {
        link = '/'
      }
      if (link.endsWith('/') && link.length > 1) {
        link = link.slice(0, -1)
      }
      item.link = link
    }
    if (item.items) {
      cleanSidebarLinks(item.items)
    }
  }
}

function buildSidebar(locale: WikiLocale): DefaultTheme.SidebarItem[] {
  const isRoot = locale.key === 'root'
  const scanStartPath = isRoot ? '' : locale.key
  const otherLocaleKeys = wikiLocales
    .map(l => l.key)
    .filter(k => k !== locale.key)
  const excludeByGlobPattern = [
    ...otherLocaleKeys.map(k => `${k}/**`),
    ...(isRoot ? ['tools/**', 'setup/**'] : [])
  ]

  const sidebar = generateSidebar({
    documentRootPath: 'docs',
    scanStartPath,
    resolvePath: isRoot ? '/' : `/${locale.key}/`,
    basePath: isRoot ? '/' : `/${locale.key}/`,
    useTitleFromFileHeading: true,
    useTitleFromFrontmatter: true,
    useFolderTitleFromIndexFile: true,
    useFolderLinkFromIndexFile: true,
    collapsed: false,
    excludeByGlobPattern,
    manualSortFileNameByPriority: [
      'overview.md',
      'features.md',
      'quick-start.md',
      'installation',
      'integrations',
      'settings',
      'tools.md',
      'status.md',
      'glossary.md',
      'troubleshooting.md',
      'faq.md',
      'official-links.md',
      'android-tv.md',
      'android-mobile.md',
      'windows.md',
      'linux.md',
      'macos.md',
      'ios.md',
      'webos.md',
      'tizen.md',
      'addons.md',
      'debrid.md',
      'usenet.md',
      'tmdb-mdblist-trakt.md',
      'trakt.md',
      'player.md',
      'ui-and-customization.md',
      'profiles.md',
      'collections.md',
      'badges.md'
    ]
  })

  const sidebarItems = sidebar as DefaultTheme.SidebarItem[]
  cleanSidebarLinks(sidebarItems)

  if (isRoot) {
    const helpLinks = new Set([siteRoutes.troubleshooting, siteRoutes.faq])
    const remainingItems = sidebarItems.filter((item) => !item.link || !helpLinks.has(item.link))
    const helpSourceItems = sidebarItems.filter((item) => item.link && helpLinks.has(item.link))
    const normalizedSettingsRoute = siteRoutes.settings.replace(/\/$/, '')
    const settingsIndex = remainingItems.findIndex((item) => item.link?.replace(/\/$/, '') === normalizedSettingsRoute)
    const insertAt = settingsIndex >= 0 ? settingsIndex + 1 : remainingItems.length

    remainingItems.splice(insertAt, 0, {
      text: 'Help',
      collapsed: false,
      items: [
        { text: 'Setup Doctor', link: siteRoutes.setupDoctor },
        ...helpSourceItems
      ]
    })

    return remainingItems
  }

  return sidebarItems
}

const locales = {
  ...Object.fromEntries(
    wikiLocales.map((locale) => [
      locale.key,
      {
        label: locale.label,
        lang: locale.lang,
        dir: locale.dir,
        link: localeRoot(locale),
        ...(locale.key === 'root'
          ? {}
          : {
              themeConfig: {
                sidebar: buildSidebar(locale),
                ...locale.themeConfig
              }
            })
      }
    ])
  ),
  translate: {
    label: 'Help translate',
    link: 'https://github.com/haaihond/Nuvio-Wiki/blob/main/TRANSLATING.md',
    lang: 'en-US'
  }
}

export default defineConfig({
  lang: 'en-US',
  title: 'Nuvio Wiki',
  titleTemplate: ':title | Nuvio Wiki',
  description: 'Community-maintained guides for installing, configuring, and using Nuvio.',
  base,
  sitemap: {
    hostname: 'https://nuvio.wiki'
  },
  cleanUrls: true,
  // Notebook's top bar is followed by a sticky outline on narrow screens.
  scrollOffset: 112,
  transformHtml: wrapNotebook,
  lastUpdated: true,
  locales,
  buildEnd: async (siteConfig) => {
    await writeLegacyRedirects(siteConfig.outDir, base)
  },
  head: [
    // Tab backgrounds belong to the browser, not the wiki's theme switch.
    ['link', { rel: 'icon', type: 'image/png', href: `${base}logo-contrast.png` }],
    ['meta', { name: 'theme-color', content: '#6b16ed' }],
    ['meta', { property: 'og:title', content: 'Nuvio Wiki' }],
    ['meta', { property: 'og:description', content: 'Community-maintained guides for installing, configuring, and using Nuvio.' }],
    ['meta', { property: 'og:type', content: 'website' }]
  ],

  themeConfig: {
    sidebar: buildSidebar(englishLocale),
    search: {
      provider: 'local',
      options: {
        miniSearch: {
          options: {
            storeFields: ['title', 'titles', 'text'],
            // VitePress strips markup but leaves character references in
            // sections. Decode once before indexing and storing plain text.
            extractField(entry, field) {
              const value = entry[field]
              if (field === 'titles') return value.map((title: string) => decodeHTMLStrict(title))
              return field === 'title' || field === 'text' ? decodeHTMLStrict(value) : value
            }
          }
        }
      }
    }
  },

  markdown: {
    lineNumbers: true,
    headers: {
      level: [2, 3]
    },
    config(md) {
      // Vite resolves these public images and adds the configured base itself.
      mermaidDiagrams(md)
      platformBadges(md)
    },
    theme: {
      light: 'github-light',
      dark: 'github-dark'
    }
  },

  vite: {
    plugins: [
      tailwindcss(),
      {
        // Match the production Nginx route in deploy/nginx/wiki-api.location.conf.
        // Otherwise opening a link created by the local profile editor lands on
        // a VitePress 404 instead of the shared-setup receiver.
        name: 'nuvio:shared-setup-links',
        configureServer(server) {
          const prefix = base + 'setup/'
          server.middlewares.use((request, response, next) => {
            const path = request.url?.split('?')[0]
            if (!path?.startsWith(prefix) || !['GET', 'HEAD'].includes(request.method ?? '')) return next()
            const code = path.slice(prefix.length).replace(/\/$/, '')
            if (!/^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$/i.test(code)) return next()
            response.writeHead(302, {
              Location: prefix + '?code=' + code,
              'Cache-Control': 'no-store',
              'Referrer-Policy': 'no-referrer',
              'X-Robots-Tag': 'noindex, nofollow'
            })
            response.end()
          })
        }
      }
    ],
    server: {
      proxy: {
        '/api/aiostreams': {
          target: 'https://aiostreamsfortheweebsstable.midnightignite.me',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api\/aiostreams/, '/api/v1')
        },
        '/api/ai': {
          target: 'http://localhost:3001',
          changeOrigin: true
        },
        // The backend builds callback URLs from Host. Keep them on the
        // exact origin that initiated the popup; never relax postMessage checks.
        '/api/trakt': { target: 'http://localhost:3001', changeOrigin: false },
        '/api/simkl': { target: 'http://localhost:3001', changeOrigin: false },
        '/api/penguplay': {
          target: 'http://localhost:3001',
          changeOrigin: true
        },
        '/api/status': {
          target: 'http://localhost:3001',
          changeOrigin: true
        },
        '/api/setup-doctor': {
          target: 'http://localhost:3001',
          changeOrigin: true
        },
        '/api/page-feedback': {
          target: 'http://localhost:3001',
          changeOrigin: true
        },
        '/api/setup-profiles': {
          target: 'http://localhost:3001',
          changeOrigin: true
        },
        '/api/admin': {
          target: 'http://localhost:3001',
          changeOrigin: true
        }
      }
    },
    esbuild: {
      target: 'esnext'
    },
    optimizeDeps: {
      // Avoid invalidating an open editor when a lazy tool or search loads
      // its dependencies for the first time on the development server.
      entries: ['.vitepress/theme/coolify/Notebook.tsx'],
      include: ['@lucide/vue', 'fflate', 'minisearch', 'react', 'react-dom/client', 'react/jsx-runtime', 'react/jsx-dev-runtime'],
      esbuildOptions: {
        target: 'esnext'
      }
    },
    build: {
      target: 'esnext',
      chunkSizeWarningLimit: 3000,
      rollupOptions: {
        onwarn(warning, warn) {
          // Fumadocs also supports React server components. VitePress builds
          // an ordinary browser bundle, where this directive has no effect.
          if (warning.code === 'MODULE_LEVEL_DIRECTIVE' && warning.id?.includes('/node_modules/')
            && warning.message.includes('"use client"')) return
          warn(warning)
        },
        output: {
          manualChunks(id) {
            if (id.includes('P2PGenerator')) return 'p2p-generator'
          }
        }
      }
    }
  }
})
