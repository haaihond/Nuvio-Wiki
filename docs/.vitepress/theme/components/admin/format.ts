import type { CapacityMetric } from './report'

export function normalizeArray<T>(value: T[] | null | undefined): T[] {
  return Array.isArray(value) ? value : []
}

export function finiteNumber(value: unknown): number | null {
  const number = typeof value === 'number' ? value : Number.NaN
  return Number.isFinite(number) ? number : null
}

export function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

export function normalizedPercent(value: unknown): number | null {
  const number = finiteNumber(value)
  if (number === null) return null
  return clamp(number * 100, 0, 100)
}

export function capacityPercent(value: CapacityMetric | null | undefined): number | null {
  const used = finiteNumber(value?.used)
  const total = finiteNumber(value?.total)
  if (used === null || total === null || total <= 0) return null
  return clamp((used / total) * 100, 0, 100)
}

export function formatNumber(value: unknown, maximumFractionDigits = 0) {
  const number = finiteNumber(value)
  if (number === null) return '—'
  return new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits }).format(number)
}

const numberFormatter = new Intl.NumberFormat()

export function formatExactNumber(value: unknown) {
  const number = finiteNumber(value)
  return number === null ? '—' : numberFormatter.format(number)
}

export function formatPercent(value: unknown) {
  const percent = normalizedPercent(value)
  return percent === null ? '—' : `${percent.toFixed(percent >= 10 ? 1 : 2)}%`
}

export function formatDuration(value: unknown) {
  const milliseconds = finiteNumber(value)
  if (milliseconds === null) return '—'
  if (milliseconds >= 1_000) return `${(milliseconds / 1_000).toFixed(milliseconds >= 10_000 ? 1 : 2)} s`
  return `${Math.round(milliseconds)} ms`
}

export function formatBytes(value: unknown) {
  const bytes = finiteNumber(value)
  if (bytes === null) return '—'
  if (bytes === 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  const index = clamp(Math.floor(Math.log(Math.abs(bytes)) / Math.log(1024)), 0, units.length - 1)
  return `${(bytes / (1024 ** index)).toFixed(index > 1 ? 1 : 0)} ${units[index]}`
}

export function formatUptime(value: unknown) {
  const seconds = finiteNumber(value)
  if (seconds === null || seconds < 0) return '—'
  const days = Math.floor(seconds / 86_400)
  const hours = Math.floor((seconds % 86_400) / 3_600)
  const minutes = Math.floor((seconds % 3_600) / 60)
  if (days) return `${days}d ${hours}h ${minutes}m`
  if (hours) return `${hours}h ${minutes}m`
  return `${minutes}m`
}

const dateOptions: Intl.DateTimeFormatOptions = {
  month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
}
const dateFormatter = new Intl.DateTimeFormat(undefined, dateOptions)
const preciseDateFormatter = new Intl.DateTimeFormat(undefined, { ...dateOptions, second: '2-digit' })

export function formatDate(value: unknown, includeSeconds = false) {
  if (typeof value !== 'string' || !value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return (includeSeconds ? preciseDateFormatter : dateFormatter).format(date)
}

export function humanizeKey(value: string) {
  return value
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .toLowerCase()
    .replace(/^\w/, (character) => character.toUpperCase())
}

export function formatUnknown(value: unknown): string {
  if (value === null || value === undefined) return '—'
  if (typeof value === 'boolean') return value ? 'Yes' : 'No'
  if (typeof value === 'number') return formatExactNumber(value)
  if (typeof value === 'string') return value || '—'
  if (Array.isArray(value)) return value.map(formatUnknown).join(', ') || '—'
  if (typeof value === 'object') {
    return Object.entries(value as Record<string, unknown>)
      .slice(0, 3)
      .map(([key, nested]) => `${humanizeKey(key)}: ${formatUnknown(nested)}`)
      .join(' · ') || '—'
  }
  return String(value)
}

export function objectEntries(value: Record<string, unknown> | null | undefined) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return []
  return Object.entries(value).slice(0, 10).map(([key, entryValue]) => ({
    key,
    label: humanizeKey(key),
    value: key.endsWith('At') ? formatDate(entryValue) : formatUnknown(entryValue)
  }))
}


export function responseTone(value: unknown) {
  const status = finiteNumber(value)
  if (status === null) return 'neutral'
  if (status >= 500) return 'danger'
  if (status >= 400) return 'warning'
  if (status >= 200 && status < 400) return 'success'
  return 'neutral'
}

const clock = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
const preciseClock = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })

export function formatTime(value?: string | null, seconds = false) {
  return value && Number.isFinite(Date.parse(value))
    ? (seconds ? preciseClock : clock).format(new Date(value)) : '—'
}
