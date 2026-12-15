<script setup lang="ts">
import { computed, defineAsyncComponent, h, nextTick, onBeforeUnmount, onMounted, ref, type Component } from 'vue'
import { withBase } from 'vitepress'
import {
  Activity, ArrowLeft, ArrowLeftRight, ArrowRight, ArrowRightToLine, BadgeCheck,
  Rocket, Check, ChevronRight, Copy, FileDown, Network, SlidersHorizontal, Stethoscope
} from '@lucide/vue'
import { toolFromHash, tools, type ToolId } from '../toolCatalog'

const load = (loader: () => Promise<{ default: Component }>) => defineAsyncComponent({
  loader,
  delay: 150,
  loadingComponent: () => h('p', { class: 'tool-muted', role: 'status' }, 'Opening tool…'),
  errorComponent: () => h('div', { class: 'tool-stack tool-panel', role: 'alert' }, [
    h('p', 'This tool didn’t load. Check your connection and try again.'),
    h('button', { type: 'button', class: 'tool-btn', onClick: () => location.reload() }, 'Reload page')
  ])
})

const expanded = { defaultExpanded: true, hideTip: true, hideHeader: true }
const editors: Record<ToolId, { component: Component; icon: Component; props?: Record<string, boolean> }> = {
  quickstart: { icon: Rocket, component: load(() => import('./NuvioQuickstart.vue')), props: expanded },
  p2p: { icon: Network, component: load(() => import('./P2PGenerator.vue')) },
  'configuration-profiles': { icon: SlidersHorizontal, component: load(() => import('./NuvioConfigurationProfiles.vue')) },
  'badge-editor': { icon: BadgeCheck, component: load(() => import('./NuvioBadgeEditor.vue')) },
  'sync-bridge': { icon: ArrowLeftRight, component: load(() => import('./NuvioTraktBridge.vue')), props: expanded },
  'stremio-migration': { icon: ArrowRightToLine, component: load(() => import('./StremioNuvioMigration.vue')) },
  'profile-transfer': { icon: FileDown, component: load(() => import('./NuvioProfileTransfer.vue')) }
}

const groups = Array.from(new Set(tools.map(tool => tool.group)), group => ({
  group, tools: tools.filter(tool => tool.group === group)
}))
const active = ref<ReturnType<typeof toolFromHash>>()
const editor = computed(() => active.value && editors[active.value.id])
const title = ref<HTMLElement>()
const copied = ref<'idle' | 'copied' | 'failed'>('idle')
let resetCopy: ReturnType<typeof setTimeout>

async function copyLink() {
  clearTimeout(resetCopy)
  try {
    // Never share arbitrary query strings (for instance an OAuth callback).
    await navigator.clipboard.writeText(location.origin + withBase('/tools') + '#' + active.value!.id)
    copied.value = 'copied'
  } catch {
    copied.value = 'failed'
  }
  resetCopy = setTimeout(() => { copied.value = 'idle' }, 2000)
}

function syncHash(event?: Event) {
  const next = toolFromHash(location.hash)
  if (next && location.hash !== '#' + next.id) {
    // Migrate old bookmarks without adding a dead entry to Back/Forward.
    history.replaceState(history.state, '', '#' + next.id)
  }
  if (next === active.value) return
  active.value = next
  copied.value = 'idle'
  if (event) nextTick(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
    title.value?.focus({ preventScroll: true })
  })
}

onMounted(() => {
  syncHash()
  window.addEventListener('hashchange', syncHash)
  window.addEventListener('popstate', syncHash)
})
onBeforeUnmount(() => {
  clearTimeout(resetCopy)
  window.removeEventListener('hashchange', syncHash)
  window.removeEventListener('popstate', syncHash)
})
</script>

<template>
  <div class="workspace not-prose wiki-tool" :data-tool="active?.id">
    <div v-if="active" class="workspace-toolbar">
      <a class="all-tools" :href="withBase('/tools')"><ArrowLeft aria-hidden="true" /> All tools</a>
      <button type="button" class="tool-btn tool-btn--sm tool-btn--quiet" aria-live="polite" @click="copyLink">
        <Check v-if="copied === 'copied'" aria-hidden="true" /><Copy v-else aria-hidden="true" />
        {{ copied === 'copied' ? 'Link copied' : copied === 'failed' ? 'Copy failed' : 'Copy link' }}
      </button>
    </div>

    <header v-if="active?.id !== 'badge-editor'" class="workspace-title">
      <h1 ref="title" tabindex="-1">{{ active?.name ?? 'Tools' }}</h1>
      <p>{{ active?.summary ?? 'Set up Nuvio, customize your streams or move data between accounts.' }}</p>
    </header>

    <div v-if="!active" class="directory">
      <section v-for="group in groups" :key="group.group" :aria-label="group.group">
        <h2>{{ group.group }}</h2>
        <div class="tool-list">
          <a v-for="tool in group.tools" :key="tool.id" :href="withBase('/tools#' + tool.id)" class="tool-entry">
            <span class="tool-icon"><component :is="editors[tool.id].icon" aria-hidden="true" /></span>
            <span class="tool-copy"><strong>{{ tool.name }}</strong><span>{{ tool.summary }}</span></span>
            <ArrowRight class="tool-arrow" aria-hidden="true" />
          </a>
        </div>
      </section>
      <section class="health" aria-label="Diagnostics">
        <h2>Diagnostics</h2>
        <div class="tool-list">
          <a class="tool-entry" :href="withBase('/tools/setup-doctor')">
            <span class="tool-icon"><Stethoscope aria-hidden="true" /></span>
            <span class="tool-copy"><strong>Setup Doctor</strong><span>Find a fix for setup, playback or connection problems.</span></span>
            <ChevronRight class="tool-arrow" aria-hidden="true" />
          </a>
          <a class="tool-entry" :href="withBase('/status')">
            <span class="tool-icon"><Activity aria-hidden="true" /></span>
            <span class="tool-copy"><strong>Service status</strong><span>Check whether Nuvio and related services are online.</span></span>
            <ChevronRight class="tool-arrow" aria-hidden="true" />
          </a>
        </div>
      </section>
    </div>

    <!-- Keep drafts when moving between editors, but never render a hidden
         copy of each editor or start their network requests on the index. -->
    <KeepAlive>
      <component v-if="editor && active" :is="editor.component" :key="active.id" v-bind="editor.props" />
    </KeepAlive>
  </div>
</template>

<style scoped>
.workspace { container-type: inline-size; padding-bottom: 32px; }
.workspace-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 16px;
  color: var(--color-fd-muted-foreground);
}
.workspace[data-tool="badge-editor"] .workspace-toolbar { margin-bottom: 10px; }
.workspace-toolbar .tool-btn { color: inherit; }
.all-tools { display: inline-flex; align-items: center; gap: 8px; min-height: 36px; font-size: 13px; font-weight: 500; }
.all-tools svg { width: 16px; height: 16px; }
.all-tools:hover, .workspace-toolbar .tool-btn:hover { color: var(--color-fd-primary); }
.workspace-title { display: grid; gap: 6px; margin-bottom: clamp(20px, 3cqi, 32px); }
.workspace-title h1 { font-size: clamp(25px, 4cqi, 30px); letter-spacing: -.035em; font-weight: 650; outline: none; }
.workspace-title p { max-width: 700px; font-size: 15px; color: var(--color-fd-muted-foreground); }
.directory { display: grid; gap: 28px; }
.directory section { min-width: 0; }
.directory h2 { font-size: 16px; margin-bottom: 12px; }
.tool-list { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 280px), 1fr)); gap: 12px; }
.tool-entry {
  display: flex;
  position: relative;
  min-width: 0;
  align-items: flex-start;
  gap: 12px;
  padding: clamp(14px, 1.8cqi, 20px);
  border: 1px solid var(--color-fd-border);
  border-radius: 12px;
  background: var(--color-fd-card);
  color: var(--color-fd-foreground);
  transition: background-color 140ms, border-color 140ms;
}
.tool-icon {
  display: grid;
  place-items: center;
  flex: 0 0 36px;
  height: 36px;
  border-radius: 9px;
  border: 1px solid var(--color-fd-border);
  background: var(--color-fd-background);
  color: var(--color-fd-primary);
}
.tool-icon svg { width: 19px; height: 19px; }
.tool-copy { display: grid; gap: 5px; }
.tool-copy strong { font-weight: 600; font-size: 15px; letter-spacing: -.015em; }
.tool-copy > span { color: var(--color-fd-muted-foreground); font-size: 13px; }
.tool-arrow { width: 16px; height: 16px; flex-shrink: 0; margin: 3px 0 0 auto; color: var(--color-fd-muted-foreground); }
.tool-entry:is(:hover, :focus-visible) {
  border-color: color-mix(in srgb, var(--color-fd-primary) 64%, var(--color-fd-border));
  background: var(--color-fd-accent);
}
.tool-entry:is(:hover, :focus-visible) :is(.tool-arrow, strong) { color: var(--color-fd-primary); }
@container (min-width: 618px) {
  .directory { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 24px 12px; }
  .directory section { display: grid; grid-template-rows: auto 1fr; }
  .directory section:nth-child(-n+2) { grid-column: 1 / -1; }
  .directory section:nth-child(4) { grid-column: 2 / -1; }
  .tool-list { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .directory section:nth-child(3) .tool-list { grid-template-columns: minmax(0, 1fr); }
  .directory section:nth-child(4) .tool-list { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@container (min-width: 618px) and (max-width: 910px) {
  .tool-entry { display: grid; grid-template-columns: 1fr auto; align-content: start; gap: 10px 8px; }
  .tool-icon { width: 34px; height: 34px; }
  .tool-copy { grid-column: 1 / -1; grid-row: 2; }
  .tool-arrow { grid-column: 2; grid-row: 1; align-self: center; margin-block: 0; }
}
@container (min-width: 572px) and (max-width: 617px) {
  .tool-list .tool-entry:nth-child(3) { grid-column: 1 / -1; }
}
@container (max-width: 560px) {
  .directory { gap: 22px; }
  .directory h2 { margin-bottom: 8px; }
  .tool-list { gap: 8px; }
  .workspace-toolbar { margin-bottom: 8px; }
}
</style>
