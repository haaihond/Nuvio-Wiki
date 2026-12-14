import { areas, type Check, type Issue, type Platform, type Recommendation } from './setup-doctor/core.ts'
import { setupIssues } from './setup-doctor/install.ts'
import { sourceIssues } from './setup-doctor/sources.ts'
import { videoIssues, trackIssues } from './setup-doctor/playback.ts'
import { syncIssues } from './setup-doctor/sync.ts'
import { networkIssues } from './setup-doctor/network.ts'

export { areas, platforms } from './setup-doctor/core.ts'
export type { Issue, Platform, PlatformId, Recommendation } from './setup-doctor/core.ts'

export const issues = [...sourceIssues, ...setupIssues, ...videoIssues, ...trackIssues, ...syncIssues, ...networkIssues]

const common = ['first-setup', 'no-streams', 'login', 'buffering-sub', 'file-type-unsupported', 'progress']
export const categories = { common: 'Common issues', ...areas }
export type Category = keyof typeof categories

function normalize(value: string) {
  return value.toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, ' ')
    .replace(/\b(log|sign) in\b/g, '$1in')
    .replace(/\badd ons?\b/g, 'addon')
    .replace(/\b(real|all) debrid\b/g, '$1debrid')
    .replace(/\bsubs\b/g, 'subtitles')
    .trim()
}

const searchIndex = issues.map(item => ({
  item,
  label: normalize(item.label),
  words: normalize([item.label, item.hint, item.keywords].join(' ')).split(' ')
}))
const fillers = new Set(['a', 'an', 'the', 'i', 'my', 'to', 'are', 'is', 'it', 'on', 'in', 'of', 'cant', 'wont', 'does', 'doesnt', 'nuvio'])

export function findIssues(category: Category, query: string) {
  const search = normalize(query)
  if (!query.trim()) {
    return category === 'common'
      ? common.map(id => issues.find(issue => issue.id === id)!)
      : issues.filter(issue => issue.area === category)
  }
  // Prefer words in the issue title to keywords. Search stays on this device.
  const terms = search.split(' ').filter(term => term && !fillers.has(term))
  if (!terms.length) return []
  const matches = searchIndex.filter(({ words }) =>
    terms.every(term => words.some(word => word.startsWith(term))))
  const score = (label: string) => terms.filter(term => label.includes(term)).length
  if (matches.length) return matches.sort((a, b) => score(b.label) - score(a.label)).map(({ item }) => item)
  return issues.filter(item => terms.every(term => normalize(areas[item.area]).includes(term)))
}

export interface Visit {
  check: Check
  selected?: number
}

export interface Diagnosis {
  visits: Visit[]
  result?: Recommendation
}

// Recompute from the root whenever an earlier answer changes. Only the visited
// prefix can be included in the answer review or optional feedback.
export function diagnose(platform: Platform, issue: Issue, answers: readonly number[]): Diagnosis {
  const visits: Visit[] = []
  let current: Check | Recommendation = issue.start(platform)
  while (current.kind === 'check') {
    const selected = answers[visits.length]
    const destination: Check | Recommendation | undefined = current.options[selected]?.[1]
    if (!destination) return { visits: [...visits, { check: current }] }
    visits.push({ check: current, selected })
    current = destination
  }
  return { visits, result: current }
}

export function chooseAnswer(answers: readonly number[], index: number, selected: number) {
  return answers[index] === selected ? answers : [...answers.slice(0, index), selected]
}

export function feedbackPayload(
  helpful: boolean, platform: Platform, issue: Issue, diagnosis: Diagnosis, page: string
) {
  if (!diagnosis.result) throw new Error('Feedback requires a completed check.')
  return {
    helpful,
    platformId: platform.id, platform: platform.label,
    areaId: issue.area, area: areas[issue.area],
    symptomId: issue.id, symptom: issue.label,
    page,
    answers: diagnosis.visits.map(({ check, selected }) => ({
      id: check.id, label: check.prompt, value: check.options[selected!][0]
    })),
    results: [{ id: diagnosis.result.id, label: diagnosis.result.title }]
  }
}

export type MonitorState = 'unknown' | 'outage' | 'degraded' | 'operational'

type Service = { group?: string; id?: string; status?: string; checkedAt?: string }

export function monitorState(data: { services?: Service[]; partial?: boolean } | null, now = Date.now()): MonitorState {
  if (!Array.isArray(data?.services)) return 'unknown'
  const nuvio = data.services.filter(s => s?.group === 'Nuvio' || (typeof s?.id === 'string' && s.id.startsWith('nuvio-')))
  const states = nuvio.map(service => {
    const age = now - Date.parse(service.checkedAt ?? '')
    return age >= -60_000 && age <= 15 * 60_000 ? service.status : 'unknown'
  })
  if (states.includes('outage')) return 'outage'
  if (states.includes('degraded')) return 'degraded'
  if (states.length && !data.partial && states.every(state => state === 'operational')) return 'operational'
  return 'unknown'
}
