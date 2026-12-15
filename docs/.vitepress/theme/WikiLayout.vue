<script setup lang="ts">
import { defineAsyncComponent, onBeforeUnmount, onMounted, shallowRef, watch } from 'vue'
import { useData, useRouter, withBase } from 'vitepress'
import type { SharedProps } from 'fumadocs-ui/contexts/search'
import PageFeedback from './components/PageFeedback.vue'
import { mountNotebook } from './coolify/client'

const NuvioSearch = defineAsyncComponent(() => import('./components/NuvioSearch.vue'))
const { page, site, frontmatter, isDark, localeIndex } = useData()
const router = useRouter()
const search = shallowRef<SharedProps>()
const content = shallowRef<HTMLElement>()
let scrollAreas: ResizeObserver | undefined

function observeScrollAreas() {
  scrollAreas?.disconnect()
  content.value?.querySelectorAll('figure.mermaid-diagram, table, div[class*="language-"] pre').forEach(element => {
    if (!element.closest('.not-prose')) scrollAreas?.observe(element)
  })
}

let releaseRouteGuard: (() => void) | undefined
let notebook: ReturnType<typeof mountNotebook> | undefined

onMounted(() => {
  // VitePress would replace the initial lean page module on Back/Forward,
  // discarding <KeepAlive> and its drafts. In-page tool history is handled
  // by the workspace's popstate/hashchange listeners, not a page load.
  const previous = router.onBeforePageLoad
  const keepDrafts = (href: string) => {
    if (page.value.relativePath === 'tools.md' &&
        new URL(href, location.href).pathname === router.route.path) return false
    return previous?.(href)
  }
  router.onBeforePageLoad = keepDrafts
  releaseRouteGuard = () => {
    if (router.onBeforePageLoad === keepDrafts) router.onBeforePageLoad = previous
  }

  // Give wide diagrams, tables and code samples a keyboard scroll target
  // only at widths where they actually overflow.
  scrollAreas = new ResizeObserver(entries => {
    for (const { target } of entries) {
      if (target.scrollWidth > target.clientWidth + 1) target.setAttribute('tabindex', '0')
      else target.removeAttribute('tabindex')
    }
  })
  observeScrollAreas()
  notebook = mountNotebook(page.value, site.value, {
    dark: isDark.value,
    toggleTheme: () => { isDark.value = !isDark.value },
    search: state => { search.value = state },
    push: href => { void router.go(href) }
  })
})
watch([page, site, isDark], ([page, site, dark]) => notebook?.render(page, site, dark), { flush: 'post' })
watch(page, observeScrollAreas, { flush: 'post' })
onBeforeUnmount(() => {
  releaseRouteGuard?.()
  scrollAreas?.disconnect()
  notebook?.dispose()
})
</script>

<template>
  <div ref="content" :class="['wiki-content', frontmatter.pageClass]">
    <template v-if="page.isNotFound">
      <h1>Page not found</h1>
      <p>We couldn’t find this guide. <a :href="withBase('/')">Browse Nuvio Wiki</a></p>
    </template>
    <Content v-else />
    <footer v-if="!page.isNotFound && !frontmatter.layout && frontmatter.aside !== false" class="not-prose wiki-meta">
      <PageFeedback />
      <div class="page-details">
        <time v-if="page.lastUpdated" :datetime="new Date(page.lastUpdated).toISOString()">
          {{ localeIndex === 'nl' ? 'Bijgewerkt' : 'Updated' }}
          {{ new Date(page.lastUpdated).toLocaleDateString(site.lang, { dateStyle: 'medium', timeZone: 'UTC' }) }}
        </time>
        <a :href="'https://github.com/haaihond/Nuvio-Wiki/edit/main/docs/' + encodeURI(page.relativePath)"
          target="_blank" rel="noopener noreferrer">{{ localeIndex === 'nl' ? 'Bewerk deze pagina' : 'Edit this page' }}</a>
      </div>
    </footer>
    <NuvioSearch v-if="search?.open" :is-dutch="localeIndex === 'nl'" @close="search?.onOpenChange(false)" />
  </div>
</template>
