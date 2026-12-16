import { onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import type { AdminOverview, CredentialStatus } from './report'

export function useReport(visible: () => boolean, onLogout: () => void, onClear: () => void) {
  const report = shallowRef<AdminOverview | null>(null)
  const loading = ref(true)
  const signingOut = ref(false)
  const signOutFailed = ref(false)
  const expired = ref(false)
  const error = ref(false)
  const paused = ref(false)
  const saving = ref(false)
  let lastSuccess = 0
  let request: AbortController | undefined
  let expiryTimer: ReturnType<typeof setTimeout> | undefined
  let poll: ReturnType<typeof setInterval> | undefined
  let deadline = 0
  let mounted = false

  function clearReport() {
    clearInterval(poll)
    clearTimeout(expiryTimer)
    deadline = 0
    request?.abort()
    request = undefined
    report.value = null
    error.value = loading.value = saving.value = false
    onClear()
  }
  function expire() {
    clearReport()
    expired.value = true
  }
  function scheduleExpiry(snapshot: AdminOverview, started: number) {
    clearTimeout(expiryTimer)
    const { idleTtlMs, currentSessionExpiresAt } = snapshot.security || {}
    const remaining = Date.parse(currentSessionExpiresAt || '') - Date.parse(snapshot.generatedAt || '')
    // Honor the server's display deadline even offline and after tab suspension.
    const ttl = Math.min(idleTtlMs ?? 30 * 60_000, Number.isFinite(remaining) ? remaining : Infinity)
    deadline = started + ttl
    expiryTimer = setTimeout(expire, Math.max(0, deadline - Date.now()))
  }

  async function refresh() {
    if (!visible() || signingOut.value || signOutFailed.value || saving.value || !mounted) return
    const controller = new AbortController()
    request?.abort()
    request = controller
    loading.value = true
    const started = Date.now()
    const timeout = setTimeout(() => controller.abort(), 20_000)
    try {
      const response = await fetch('/api/admin/overview', {
        headers: { Accept: 'application/json' }, credentials: 'same-origin', cache: 'no-store',
        redirect: 'error', signal: controller.signal
      })
      if (request !== controller) return
      if ([401, 403, 404].includes(response.status)) return expire()
      if (!response.ok) throw new Error()
      const snapshot: AdminOverview = await response.json()
      if (request !== controller) return
      if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) throw new Error()
      report.value = snapshot
      error.value = false
      expired.value = false
      lastSuccess = Date.now()
      scheduleExpiry(snapshot, started)
    } catch {
      if (request === controller) error.value = true
    } finally {
      clearTimeout(timeout)
      if (request === controller) {
        request = undefined
        loading.value = false
      }
    }
  }
  async function logout() {
    if (signingOut.value || saving.value) return
    signingOut.value = true
    signOutFailed.value = false
    expired.value = true
    clearReport()
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 20_000)
    try {
      const response = await fetch('/api/admin/session', {
        method: 'DELETE', credentials: 'same-origin', cache: 'no-store', redirect: 'error',
        signal: controller.signal, keepalive: true
      })
      if (response.status !== 204) throw new Error()
      if (mounted) onLogout()
    } catch {
      // Keep sensitive content out of the DOM if revocation is uncertain.
      signOutFailed.value = true
    } finally {
      clearTimeout(timeout)
      signingOut.value = false
    }
  }

  function beginSave() {
    saving.value = true
    request?.abort()
    request = undefined
    loading.value = false
  }
  function finishSave(status?: CredentialStatus) {
    saving.value = false
    if (!report.value) return
    if (status) report.value = { ...report.value, credentials: status }
    void refresh()
  }
  function checkVisibility() {
    clearInterval(poll)
    if (!mounted || !visible() || document.visibilityState === 'hidden' || expired.value) return
    if (deadline && Date.now() >= deadline) return expire()
    if (paused.value) return
    if (!loading.value && Date.now() - lastSuccess >= 30_000) void refresh()
    poll = setInterval(() => { if (!loading.value) void refresh() }, 30_000)
  }
  function sync() {
    if (!mounted) return
    if (!visible()) return clearReport()
    expired.value = signOutFailed.value = paused.value = false
    void refresh()
    checkVisibility()
  }
  watch(visible, sync)
  watch([paused, expired], checkVisibility)
  onMounted(() => {
    mounted = true
    document.addEventListener('visibilitychange', checkVisibility)
    sync()
  })
  onBeforeUnmount(() => {
    mounted = false
    clearReport()
    document.removeEventListener('visibilitychange', checkVisibility)
  })
  return {
    report, loading, signingOut, signOutFailed, expired, error, paused, saving,
    refresh, logout, expire, beginSave, finishSave
  }
}
