import { compileBadgePattern, type PatternTestResult } from '../badgeEditorUtils'

// Imported regex can backtrack for a very long time, even on a short title.
// Run every match off the UI thread. Report progress so the editor can name a
// troublesome rule even if it has to terminate this worker.
self.onmessage = ({ data }: MessageEvent<{ patterns: string[], titles: string[] }>) => {
  const rows: PatternTestResult[][] = data.titles.map(() => [])
  data.patterns.forEach((pattern, index) => {
    self.postMessage({ current: index })
    try {
      if (!pattern.trim()) throw new Error('Add a keyword or pattern.')
      const regex = compileBadgePattern(pattern)
      data.titles.forEach((text, i) => {
        const match = regex.exec(text)
        rows[i].push({ matches: Boolean(match), match: match?.[0] ?? '', offset: match?.index, error: '' })
      })
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Invalid pattern.'
      for (const row of rows) row.push({ matches: false, match: '', error: message.slice(-240) })
    }
  })
  self.postMessage({ rows })
}
