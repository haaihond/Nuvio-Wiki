import { computed, onMounted, onUnmounted, ref, shallowRef } from 'vue'
import { parseBadgeDocument, validateBadgeDocument, type BadgeDocument } from '../badgeEditorUtils'
import { listGroups, serialize, starterSet } from './model'

// Keep previously saved sets readable. Only the JSON document belongs in
// localStorage; test titles, URLs typed into the import dialog and history
// live in memory, not in the file or the browser's saved data.
const STORAGE_KEY = 'nuvio-badge-studio-v1'
interface Snapshot { json: string, index: number }

function push(stack: Snapshot[], snapshot: Snapshot) {
  const updated = [...stack, snapshot]
  let bytes = updated.reduce((sum, item) => sum + item.json.length * 2, 0)
  while (updated.length > 1 && (bytes > 12_000_000 || updated.length > 50)) bytes -= updated.shift()!.json.length * 2
  return updated
}

export function useBadgeSet() {
  const doc = ref<BadgeDocument>(starterSet())
  const index = ref(0)
  const badge = computed(() => doc.value.filters[index.value])
  const groups = computed(() => listGroups(doc.value))
  const issues = computed(() => validateBadgeDocument(doc.value.filters, doc.value.groups))
  const errors = computed(() => issues.value.filter(item => item.severity === 'error'))
  const json = computed(() => serialize(doc.value))
  const past = shallowRef<Snapshot[]>([])
  const future = shallowRef<Snapshot[]>([])
  const status = ref<'ready' | 'saved' | 'saving' | 'unavailable' | 'recovery' | 'conflict'>('ready')
  const message = ref('')
  let saved: ReturnType<typeof setTimeout> | undefined
  let clear: ReturnType<typeof setTimeout>
  let editing = ''
  let lastEdit = 0
  let lastStored: string | null = null

  function announce(text: string) {
    clearTimeout(clear)
    message.value = text
    clear = setTimeout(() => { message.value = '' }, 2900)
  }

  function flush() {
    if (!saved) return
    clearTimeout(saved)
    saved = undefined
    try {
      // A pending pagehide save must not overwrite edits from another tab.
      if (localStorage.getItem(STORAGE_KEY) !== lastStored) {
        status.value = 'conflict'
        return
      }
      localStorage.setItem(STORAGE_KEY, json.value)
      lastStored = json.value
      status.value = 'saved'
    } catch {
      status.value = 'unavailable'
    }
  }

  function save() {
    // Don't overwrite an unreadable draft when opening an old browser profile.
    if (status.value === 'recovery' || status.value === 'conflict') return
    if (saved) clearTimeout(saved)
    status.value = 'saving'
    saved = setTimeout(flush, 230)
  }

  function snapshot(): Snapshot {
    return { json: json.value, index: index.value }
  }

  function select(next: number) {
    index.value = Math.max(0, Math.min(doc.value.filters.length - 1, next))
    editing = ''
  }

  function change(action: () => void, field = '') {
    const before = snapshot()
    action()
    if (before.json === json.value) return
    message.value = ''
    if (!field || field !== editing || Date.now() - lastEdit > 900) {
      past.value = push(past.value, before)
    }
    editing = field
    lastEdit = Date.now()
    future.value = []
    save()
  }

  function travel(back: boolean) {
    const from = back ? past : future
    const to = back ? future : past
    const next = from.value.at(-1)
    if (!next) return
    to.value = push(to.value, snapshot())
    from.value = from.value.slice(0, -1)
    doc.value = parseBadgeDocument(next.json)
    select(next.index)
    save()
    announce(back ? 'Change undone' : 'Change redone')
  }

  function storageChanged(event: StorageEvent) {
    if (event.storageArea !== localStorage || (event.key !== null && event.key !== STORAGE_KEY)) return
    if (event.newValue === lastStored || status.value === 'recovery') return
    if (saved) clearTimeout(saved)
    saved = undefined
    status.value = 'conflict'
  }

  onMounted(() => {
    window.addEventListener('pagehide', flush)
    window.addEventListener('storage', storageChanged)
    try {
      const value = localStorage.getItem(STORAGE_KEY)
      lastStored = value
      if (value) {
        try {
          doc.value = parseBadgeDocument(value)
          status.value = 'saved'
          announce('Restored local draft')
        } catch { status.value = 'recovery' }
      }
    } catch { status.value = 'unavailable' }
  })
  onUnmounted(() => {
    flush()
    clearTimeout(clear)
    window.removeEventListener('pagehide', flush)
    window.removeEventListener('storage', storageChanged)
  })

  return { doc, index, badge, groups, issues, errors, json, past, future, status, message, announce, select, change, travel }
}
