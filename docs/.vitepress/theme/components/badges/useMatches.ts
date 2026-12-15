import { onScopeDispose, ref, shallowRef, watch } from 'vue'
import type { PatternTestResult } from '../badgeEditorUtils'

export function useMatches(patterns: () => string[], titles: () => string[]) {
  const pending = ref(true)
  const rows = shallowRef<PatternTestResult[][]>([])
  const error = ref('')
  const retry = ref(0)
  let worker: Worker | undefined
  let timer: ReturnType<typeof setTimeout>

  function stop() {
    clearTimeout(timer)
    worker?.terminate()
    worker = undefined
  }

  watch(() => JSON.stringify([patterns(), titles(), retry.value]), () => {
    stop()
    rows.value = []
    error.value = ''
    const inputs = titles()
    const sources = patterns()
    pending.value = Boolean(inputs.length && sources.length)
    if (!pending.value) return
    timer = setTimeout(() => {
      let current = -1
      function fail(message: string) {
        stop()
        error.value = message
        pending.value = false
      }
      const unavailable = 'Preview unavailable. Allow web workers in this browser, then try again.'
      try {
        const next = new Worker(new URL('./matcher.worker.ts', import.meta.url), { type: 'module' })
        worker = next
        timer = setTimeout(() => {
          fail(current >= 0
            ? 'Preview paused at rule ' + (current + 1) + '. Try a simpler pattern or shorter title.'
            : 'The preview took too long. Try again.')
        }, 2000)
        next.onmessage = ({ data }) => {
          if (worker !== next) return
          if (typeof data.current === 'number') current = data.current
          else {
            rows.value = data.rows
            pending.value = false
            stop()
          }
        }
        next.onerror = () => { if (worker === next) fail(unavailable) }
        next.postMessage({ patterns: sources, titles: inputs })
      } catch {
        fail(unavailable)
      }
    }, 90)
  }, { immediate: true })
  onScopeDispose(stop)
  return { rows, pending, error, retry: () => retry.value++ }
}
