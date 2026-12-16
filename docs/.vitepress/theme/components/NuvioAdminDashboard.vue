<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { useData, withBase } from 'vitepress'
import {
  Activity, BookOpenText, ChevronDown, Cpu, KeyRound, LayoutGrid, LogOut, MessageSquareText, Moon,
  Pause, Play, RefreshCw, ScrollText, ShieldCheck, Sun, TriangleAlert, X
} from '@lucide/vue'
import AdminTraffic from './admin/AdminTraffic.vue'
import AdminFeedback from './admin/AdminFeedback.vue'
import AdminLogs from './admin/AdminLogs.vue'
import AdminKeys from './admin/AdminKeys.vue'
import AdminSystem from './admin/AdminSystem.vue'
import { formatDate, formatTime } from './admin/format'
import { useReport } from './admin/useReport'
import type { AdminTab, Destination, TrafficWindow } from './admin/report'
import './admin/console.css'

const props = withDefaults(defineProps<{ visible?: boolean }>(), { visible: true })
const emit = defineEmits<{ close: [], logout: [] }>()
const { isDark } = useData()
const dialog = ref<HTMLDialogElement>()
const closeButton = ref<HTMLButtonElement>()
const panel = ref<HTMLElement>()
const destination = shallowRef<Destination>({ tab: 'overview' })
const active = computed(() => destination.value.tab)
const range = ref<TrafficWindow>('24h')
const ranges: TrafficWindow[] = ['1h', '2h', '24h', '48h']
const sections = [
  { id: 'overview', label: 'Overview', icon: LayoutGrid },
  { id: 'traffic', label: 'API traffic', icon: Activity },
  { id: 'feedback', label: 'Feedback', icon: MessageSquareText },
  { id: 'logs', label: 'Server logs', icon: ScrollText },
  { id: 'keys', label: 'API keys', icon: KeyRound },
  { id: 'knowledge', label: 'AI knowledge', icon: BookOpenText },
  { id: 'system', label: 'System', icon: Cpu }
] as const
const current = computed(() => sections.find(item => item.id === active.value)!)
const {
  report, loading, signingOut, signOutFailed, expired, error, paused, saving,
  refresh, logout, expire, beginSave, finishSave
} = useReport(() => props.visible, () => emit('logout'), () => {
  destination.value = { tab: 'overview' }
  range.value = '24h'
})
const lastUpdate = computed(() => {
  if (signingOut.value) return 'Signing out…'
  if (signOutFailed.value) return 'Sign-out unconfirmed'
  if (expired.value) return 'Session ended'
  if (loading.value) return report.value ? 'Refreshing…' : 'Loading…'
  if (!report.value) return 'Unavailable'
  return (error.value ? 'Last report ' : 'Updated ') + formatTime(report.value.generatedAt, true)
})
const liveLabel = computed(() => paused.value ? 'Resume live updates' : 'Pause live updates (every 30 seconds)')
function go(to: Destination, fromLink = false) {
  if (saving.value) return
  destination.value = to
  nextTick(() => {
    if (panel.value) panel.value.scrollTop = 0
    if (fromLink) panel.value?.querySelector('h2')?.focus()
  })
}
function moveSection(event: KeyboardEvent) {
  if (saving.value || event.altKey || event.ctrlKey || event.metaKey) return
  const i = sections.findIndex(section => section.id === (event.target as HTMLElement).id.replace('admin-tab-', ''))
  if (i < 0) return
  const last = sections.length - 1
  const next = new Map([
    ['Home', 0], ['End', last],
    ['ArrowDown', i === last ? 0 : i + 1], ['ArrowUp', i === 0 ? last : i - 1]
  ]).get(event.key)
  if (next == null) return
  event.preventDefault()
  const tab = sections[next].id
  go({ tab })
  document.getElementById('admin-tab-' + tab)?.focus()
}
function handleSelect(event: Event) {
  go({ tab: (event.target as HTMLSelectElement).value as AdminTab })
}
function close() {
  if (!saving.value && !signingOut.value) emit('close')
}
function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    event.preventDefault()
    close()
    return
  }
  if (event.key !== 'Tab' || !dialog.value) return
  const targets = [...dialog.value.querySelectorAll<HTMLElement>(
    'a[href], button, select, input, summary, [tabindex]'
  )].filter(el => el.tabIndex >= 0 && !el.matches(':disabled') && el.getClientRects().length > 0)
  const first = targets[0], last = targets.at(-1)
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault()
    last?.focus()
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault()
    first?.focus()
  }
}

let previousFocus: HTMLElement | null = null
let locked = false
let previousOverflow = ''
function openDialog() {
  previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
  if (document.body.style.overflow !== 'hidden') {
    previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    locked = true
  }
  if (!dialog.value?.open) dialog.value?.showModal()
  closeButton.value?.focus()
}
function restore() {
  dialog.value?.close()
  if (locked) document.body.style.overflow = previousOverflow
  locked = false
  previousFocus?.focus()
  previousFocus = null
}
watch(() => props.visible, show => show ? openDialog() : restore(), { flush: 'post' })
watch([expired, signOutFailed], () => {
  if (expired.value || signOutFailed.value) nextTick(() => closeButton.value?.focus())
})
onMounted(() => { if (props.visible) openDialog() })
onBeforeUnmount(restore)
</script>

<template>
  <Teleport to="body">
    <dialog v-if="visible" ref="dialog" class="not-prose wiki-tool admin-dialog nu-admin" lang="en"
      aria-labelledby="admin-title" aria-modal="true" @keydown.stop="onKeydown" @keyup.stop @cancel.prevent="close">
      <div class="ad-shell">
        <header class="ad-banner">
          <h1 id="admin-title" aria-label="Nuvio Wiki admin">
            <img :src="withBase(isDark ? '/logo.png' : '/logo-contrast.png')" alt="" width="24" height="26" />
            <span class="ad-brand">Nuvio Wiki</span><span class="ad-admin-label">Admin</span>
          </h1>
          <div v-if="report" class="ad-small-nav">
            <component class="ad-nav-icon" :is="current.icon" :size="17" /><span>{{ current.label }}</span><ChevronDown :size="15" />
            <select :value="active" aria-label="Dashboard sections" :disabled="saving" @change="handleSelect">
              <option v-for="section in sections" :key="section.id" :value="section.id">{{ section.label }}</option>
            </select>
          </div>
          <div class="ad-actions">
            <span class="ad-updated">{{ lastUpdate }}</span>
            <button v-if="report" type="button" class="ad-live" :class="{ paused: paused || error }"
              :title="liveLabel" :aria-label="liveLabel" @click="paused = !paused">
              <Play v-if="paused" :size="13" /><Pause v-else :size="13" />
              <span>{{ paused ? 'Paused' : error ? 'Retrying' : 'Live' }}</span>
            </button>
            <button type="button" class="ad-icon" title="Refresh dashboard" aria-label="Refresh dashboard"
              :disabled="loading || expired || saving || signingOut" @click="refresh">
              <RefreshCw :class="{ 'ad-spin': loading }" />
            </button>
            <button type="button" class="ad-icon" :title="isDark ? 'Light theme' : 'Dark theme'"
              :aria-label="isDark ? 'Switch to light theme' : 'Switch to dark theme'" @click="isDark = !isDark">
              <Sun v-if="isDark" /><Moon v-else />
            </button>
            <button v-if="report" type="button" class="ad-icon ad-small-signout" aria-label="Sign out" title="Sign out"
              :disabled="saving" @click="logout"><LogOut /></button>
            <button ref="closeButton" type="button" class="ad-icon ad-close" title="Close admin dashboard"
              aria-label="Close admin dashboard" :disabled="saving || signingOut" @click="close"><X /></button>
          </div>
        </header>

        <template v-if="report">
          <aside class="ad-rail">
            <nav aria-label="Dashboard sections" @keydown="moveSection">
              <template v-for="(section, index) in sections" :key="section.id">
                <p v-if="index === 0 || index === 4" class="ad-rail-heading">{{ index ? 'Manage' : 'Monitor' }}</p>
                <button :id="'admin-tab-' + section.id" type="button" :disabled="saving"
                  :aria-current="active === section.id ? 'page' : undefined" @click="go({ tab: section.id })">
                  <component :is="section.icon" :size="17" /> {{ section.label }}
                </button>
              </template>
            </nav>
            <div class="ad-session">
              <div><ShieldCheck :size="16" /> Admin session</div>
              <span v-if="report.security?.currentSessionExpiresAt">Ends {{ formatDate(report.security.currentSessionExpiresAt) }}</span>
              <button type="button" :disabled="saving" @click="logout"><LogOut :size="16" /> Sign out</button>
            </div>
          </aside>

          <section id="admin-panel" ref="panel" aria-labelledby="ad-page-title" tabindex="0" :aria-busy="loading">
            <div class="ad-body">
              <div v-if="error" class="ad-notice warning" role="alert">
                <TriangleAlert :size="18" /><span>Refresh failed. Showing the report from {{ formatDate(report.generatedAt, true) }}.</span>
                <button type="button" class="ad-link" :disabled="loading || saving" @click="refresh">Retry</button>
              </div>
              <div class="ad-heading">
                <h2 id="ad-page-title" tabindex="-1">{{ current.label }}</h2>
                <div v-if="active === 'overview' || active === 'traffic'" class="ad-switch" role="group" aria-label="Traffic time range">
                  <button v-for="period in ranges" :key="period" type="button" :aria-pressed="range === period"
                    @click="range = period">{{ period }}</button>
                </div>
              </div>
              <AdminTraffic v-if="destination.tab === 'overview' || destination.tab === 'traffic'" :key="destination.tab"
                :report="report" :range="range" :summary="destination.tab === 'overview'"
                :errors-only="destination.tab === 'traffic' && destination.errors"
                @go="go($event, true)" />
              <AdminFeedback v-else-if="destination.tab === 'feedback'" :report="report" :source="destination.source" />
              <AdminLogs v-else-if="destination.tab === 'logs'" :logs="report.serverLogs" :level="destination.level" />
              <AdminKeys v-else-if="destination.tab === 'keys'" :report="report" :provider="destination.provider"
                @begin="beginSave" @finish="finishSave" @expired="expire" @go="go($event, true)" />
              <AdminSystem v-else :report="report" :knowledge="active === 'knowledge'" @go="go($event, true)" />
              <div class="ad-mobile-footer">{{ lastUpdate }} · Closing does not sign you out.</div>
            </div>
          </section>
        </template>

        <section v-else class="ad-blank" :role="loading || signingOut ? 'status' : 'alert'">
          <template v-if="loading || signingOut">
            <RefreshCw class="ad-spin" /><h2>{{ signingOut ? 'Signing out…' : 'Loading dashboard…' }}</h2>
          </template>
          <template v-else-if="signOutFailed">
            <TriangleAlert class="warning" /><h2>Could not confirm sign-out</h2>
            <p>Your admin session may still be active. Check your connection and try again.</p>
            <button type="button" class="tool-btn tool-btn--primary" @click="logout">Retry sign-out</button>
          </template>
          <template v-else-if="expired">
            <ShieldCheck /><h2>Admin access required</h2>
            <p>Close this dashboard and sign in again from search.</p>
            <div class="tool-group">
              <button type="button" class="tool-btn tool-btn--primary" @click="close">Close dashboard</button>
              <button type="button" class="tool-btn" @click="refresh">Check session</button>
            </div>
            <p v-if="error" class="warning">Could not reach the server.</p>
          </template>
          <template v-else>
            <TriangleAlert class="warning" /><h2>Could not load the dashboard</h2>
            <p>Check your connection and try again.</p>
            <button type="button" class="tool-btn tool-btn--primary" @click="refresh">Try again</button>
          </template>
        </section>
      </div>
    </dialog>
  </Teleport>
</template>
