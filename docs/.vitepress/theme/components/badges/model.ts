import {
  cloneBadge, cloneGroup, parseBadgeDocument, serializeBadgeSet, withAndroidColorAlpha,
  type BadgeDocument, type BadgeGroup, type EditorBadge, type PatternTestResult
} from '../badgeEditorUtils.ts'

export const MAX_BYTES = 2 * 1024 * 1024
export const MAX_BADGES = 1500
export const MAX_GROUPS = 400
export const MAX_TITLE = 2000
export const MAX_TESTS = 12

const encoder = new TextEncoder()
export const fits = (json: string) => encoder.encode(json).byteLength <= MAX_BYTES

export function serialize(doc: BadgeDocument) {
  // Formatting and parser defaults can turn an accepted file into a backup
  // too large to reopen. Prefer readable JSON, then remove whitespace and,
  // only if needed, the empty defaults that the parser can reconstruct.
  const { filters, groups, extra } = doc
  const pretty = serializeBadgeSet(filters, groups, extra)
  if (fits(pretty)) return pretty
  const compact = serializeBadgeSet(filters, groups, extra, 'compact')
  return fits(compact) ? compact : serializeBadgeSet(filters, groups, extra, 'minimal')
}

export function readSet(payload: string) {
  if (!fits(payload)) throw new Error('Choose a JSON file smaller than 2 MB.')
  const doc = parseBadgeDocument(payload.replace(/^\uFEFF/, ''))
  checkSize(doc)
  return doc
}

function checkSize(doc: BadgeDocument) {
  if (doc.filters.length > MAX_BADGES || doc.groups.length > MAX_GROUPS) {
    throw new Error('A set can have up to 1,500 badges and 400 groups.')
  }
  let json: string
  try { json = serialize(doc) } catch { throw new Error('This JSON is nested too deeply to edit safely.') }
  if (!fits(json)) throw new Error('This set would exceed the 2 MB backup limit. Remove some badges or metadata first.')
}

export function availableId(name: string, ids: Set<string>) {
  const base = name.trim() || 'badge'
  let id = base
  for (let count = 2; ids.has(id); count++) id = base + '-' + count
  ids.add(id)
  return id
}

export function mergeSets(current: BadgeDocument, incoming: BadgeDocument) {
  const ids = new Set(current.filters.map(badge => badge.id.trim()))
  const groupIds = new Set(current.groups.map(group => group.id.trim()))
  let renamed = 0
  let reused = 0
  const filters = [...current.filters]
  for (const badge of incoming.filters) {
    const id = availableId(badge.id || badge.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'), ids)
    if (id !== badge.id) renamed++
    filters.push({ ...cloneBadge(badge), id })
  }
  const groups = [...current.groups]
  for (const group of incoming.groups) {
    if (groupIds.has(group.id.trim())) {
      reused++
      continue
    }
    groups.push(cloneGroup(group))
    groupIds.add(group.id.trim())
  }
  // Existing set metadata wins on conflict. Never replace custom fields on
  // existing badges or an existing group with fields from a different set.
  const result = { filters, groups, extra: { ...incoming.extra, ...current.extra } }
  checkSize(result)
  return { result, renamed, reused }
}

export function listGroups(set: BadgeDocument) {
  const names = new Map<string, string>()
  for (const group of set.groups) if (group.id) names.set(group.id, group.name || group.id)
  for (const badge of set.filters) if (badge.groupId && !names.has(badge.groupId)) names.set(badge.groupId, badge.groupId)
  return names
}

export interface KeywordRule {
  keywords: string[]
  whole: boolean
  sensitive: boolean
}

export function emptyRule(): KeywordRule {
  return { keywords: [], whole: true, sensitive: false }
}

// Do not rely on \b: underscores in filenames count as separators, and
// tokens like "HDR10+" may end in punctuation. Keep generated rules plain
// Java/JS regex, with no editor-specific fields in the exported document.
const prefix = '(?<![a-zA-Z0-9])'
const suffix = '(?![a-zA-Z0-9])'
const special = /[.*+?^\x24{}()|[\]\\]/g

export function keywordsToPattern(rule: KeywordRule) {
  if (!rule.keywords.length) return ''
  const body = rule.keywords.map(word => word.replace(special, '\\$&')).join('|')
  return (rule.sensitive ? '' : '(?i)') + (rule.whole ? prefix : '') + '(?:' + body + ')' + (rule.whole ? suffix : '')
}

export function patternToKeywords(pattern: string): KeywordRule | null {
  if (!pattern) return emptyRule()
  let text = pattern
  const sensitive = !text.startsWith('(?i)')
  if (!sensitive) text = text.slice(4)
  const whole = text.startsWith(prefix) && text.endsWith(suffix)
  if (whole) text = text.slice(prefix.length, -suffix.length)
  if (!text.startsWith('(?:') || !text.endsWith(')')) return null
  const keywords = ['']
  text = text.slice(3, -1)
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '|') keywords.push('')
    else keywords[keywords.length - 1] += text[i] === '\\' ? text[++i] : text[i]
  }
  const rule = { keywords, sensitive, whole }
  // An imported pattern is editable as keywords only if we can preserve it
  // exactly. Never simplify an arbitrary regex just because it looks similar.
  if (keywords.some(k => !k || /[\r\n,]/.test(k))) return null
  return keywordsToPattern(rule) === pattern ? rule : null
}

export const palette = [
  ['Violet', '#FFAB87FF'], ['Sky', '#FF63BDFE'], ['Cyan', '#FF46D9DE'],
  ['Mint', '#FF41DA9A'], ['Lime', '#FFA9E052'], ['Gold', '#FFFFC34B'],
  ['Orange', '#FFFF9059'], ['Rose', '#FFFF7FA7'], ['Red', '#FFFF676A'],
  ['White', '#FFFFFFFF'], ['Slate', '#FF939DB3']
] as const

export function styleFor(color: string) {
  return { tagColor: withAndroidColorAlpha(color, 18), textColor: '#FFFFFFFF', borderColor: color }
}

export const IMAGE_ROOT = 'https://raw.githubusercontent.com/vowl313/NardBadges/refs/heads/main/'

const categories = [
  ['resolution', 'Resolution', '#FFFFC34B'],
  ['source', 'Source', '#FF41DA9A'],
  ['visual', 'Video', '#FFAB87FF'],
  ['audio', 'Audio', '#FF63BDFE'],
  ['channels', 'Channels', '#FFFF7FA7'],
  ['codec', 'Codec', '#FF46D9DE'],
  ['edition', 'Edition', '#FFFF9059']
] as const

export function makeGroup(id: string, name: string, color = '#FFAB87FF'): BadgeGroup {
  return { id, name, color, borderColor: color, isExpanded: true, extra: {} }
}

export function blankBadge(id: string, groupId: string, color = '#FFAB87FF'): EditorBadge {
  return {
    id, name: '', groupId, pattern: '', imageURL: '', isEnabled: true,
    ...styleFor(color), tagStyle: 'filled', type: 'filter', extra: {}
  }
}

function template(id: string, groupId: string, name: string, file: string, tokens: string[], whole = true) {
  const category = categories.find(c => c[0] === groupId)!
  return {
    ...blankBadge(id, groupId, category[2]), name, imageURL: IMAGE_ROOT + file + '.png',
    pattern: keywordsToPattern({ keywords: tokens, sensitive: false, whole })
  }
}

// Only link to images used by the community set documented in the wiki.
// These are locally authored rules, not a bundled copy of that remote set.
export const templates = [
  template('r-4k', 'resolution', '4K', 'res-4k', ['2160p', '4K', 'UHD', '2160i', '2160']),
  template('r-fhd', 'resolution', 'Full HD', 'res-fhd', ['1080p', 'FHD', '1080i', '1080', 'Full HD', 'Full.HD', 'Full-HD']),
  template('r-hd', 'resolution', 'HD', 'res-hd', ['720p', '720', '720i']),
  template('q-remux', 'source', 'Remux', 'rel-remux', ['Remux', 'BDRemux', 'UHDRemux']),
  template('q-webdl', 'source', 'WEB-DL', 'rel-webdl', ['WEB-DL', 'WEB.DL', 'WebDL', 'WEB DL', 'WEB_DL']),
  template('q-webrip', 'source', 'WEBRip', 'rel-webrip', ['WEBRip', 'WEB-Rip', 'WEB Rip', 'WEB.Rip']),
  template('v-dv', 'visual', 'Dolby Vision', 'vis-dv', ['DV', 'DoVi', 'Dolby Vision', 'Dolby.Vision', 'Dolby-Vision']),
  template('v-hdr10p', 'visual', 'HDR10+', 'vis-hdr10plus', ['HDR10+', 'HDR10plus', 'HDR10P', 'HDR 10+']),
  { ...template('v-hdr10', 'visual', 'HDR10', 'vis-hdr10', ['HDR10']), pattern: '(?i)(?<![a-zA-Z0-9])HDR[ ._-]?10(?![a-zA-Z0-9]|[ ._-]?(?:\\+|plus|p))' },
  template('a-atmos', 'audio', 'Atmos', 'aud-atmos', ['Atmos', 'DolbyAtmos']),
  template('a-dtsx', 'audio', 'DTS:X', 'aud-dtsx', ['DTS:X', 'DTS-X', 'DTS.X', 'DTSX', 'DTS X']),
  { ...template('ch-71', 'channels', '7.1', 'ch71', ['7.1']), pattern: '(?<![0-9])7[ .]1(?![0-9])' },
  { ...template('ch-51', 'channels', '5.1', 'ch51', ['5.1']), pattern: '(?<![0-9])5[ .]1(?![0-9])' },
  template('q-bluray', 'source', 'Blu-ray', 'rel-bluray', ['BluRay', 'Blu-ray', 'Blu Ray', 'Blu.Ray', 'BDRip']),
  template('v-imax', 'visual', 'IMAX', 'vis-imax', ['IMAX']),
  template('v-sdr', 'visual', 'SDR', 'sdr', ['SDR']),
  template('a-truehd', 'audio', 'TrueHD', 'aud-truehd', ['TrueHD', 'True HD', 'True-HD', 'True.HD']),
  template('a-aac', 'audio', 'AAC', 'aac', ['AAC'], false),
  template('a-ddp', 'audio', 'Dolby Digital Plus', 'aud-ddplus', ['DDP', 'DD+', 'EAC3', 'E-AC-3', 'Dolby Digital Plus'], false),
  template('a-flac', 'audio', 'FLAC', 'flac', ['FLAC']),
  { ...template('ch-20', 'channels', 'Stereo', 'ch20', ['2.0']), pattern: '(?i)(?:(?<![0-9])2[ .]0(?![0-9])|stereo)' },
  template('c-av1', 'codec', 'AV1', 'codec-av1', ['AV1']),
  template('c-hevc', 'codec', 'HEVC', 'codec-hevc', ['HEVC', 'H265', 'x265', 'H.265']),
  template('c-avc', 'codec', 'AVC', 'codec-avc', ['AVC', 'H264', 'x264', 'H.264']),
  template('e-extended', 'edition', 'Extended', 'tag-extended', ['Extended', 'ExtendedCut']),
  template('e-bw', 'edition', 'Black & white', 'tag-bw', ['B&W', 'Black and White', 'Black & White']),
  template('e-3d', 'edition', '3D', '3d', ['3D'])
]
export const templateNames = new Map(templates.map(b => [b.imageURL, b.name]))
export const categoryMap = new Map<string, BadgeGroup>(categories.map(row => [row[0], makeGroup(row[0], row[1], row[2])]))

export function starterSet(): BadgeDocument {
  const filters = templates.slice(0, 13).map(cloneBadge)
  return {
    filters,
    groups: [...categoryMap.values()].filter(g => filters.some(b => b.groupId === g.id)).map(cloneGroup),
    extra: {}
  }
}

export const samples = [
  { title: 'Aurora Ridge', text: 'Aurora.Ridge.2026.2160p.WEB-DL.DV.Atmos.7.1.mkv' },
  { title: 'Night Train', text: 'Night_Train_1080P_WEB.DL_HDR10+_DTS-X_5.1.mkv' },
  { title: 'Solstice', text: 'Solstice.S03E12.1080p.WEBRip.HDR10.DDP5.1.H264.mkv' },
  { title: 'Alpine Run', text: 'Alpine.Run.2160p.BluRay.REMUX.TrueHD.Atmos.7.1.mkv' },
  { title: 'Deep Blue', text: 'Deep.Blue.720p.WEBRip.SDR.AV1.AAC2.0.mkv' },
  { title: 'Resolution clash', text: 'Alternate.4K.UHD.1080p.HDR10+.HDR10.Atmos.DTS-X.7.1.mkv' },
  { title: 'No tags', text: 'A title with no stream details' }
]

export type PreviewMode = 'apps' | 'groups'
export type MatchState = 'visible' | 'off' | 'invalid' | 'miss' | 'image' | 'priority' | 'duplicate' | 'limit'
export function arrangeMatches(badges: EditorBadge[], results: PatternTestResult[], mode: PreviewMode) {
  const shown: number[] = []
  const claimed = new Set<string>()
  const seen = new Set<string>()
  const status = badges.map((badge, index): MatchState => {
    if (!badge.isEnabled) return 'off'
    if (results[index]?.error) return 'invalid'
    if (!results[index]?.matches) return 'miss'
    if (mode === 'groups') {
      const group = badge.groupId.trim() || badge.id
      if (claimed.has(group)) return 'priority'
      claimed.add(group)
    }
    const url = badge.imageURL.trim().toLowerCase()
    if (!url) return 'image'
    if (mode === 'apps') {
      if (seen.has(url)) return 'duplicate'
      if (shown.length >= 9) return 'limit'
      seen.add(url)
    }
    shown.push(index)
    return 'visible'
  })
  return { shown, status }
}

export const reasons: Record<MatchState, string> = {
  visible: 'Shown in preview',
  off: 'Disabled',
  invalid: 'Check the pattern',
  miss: 'No match in this title',
  image: 'Needs an image URL',
  priority: 'An earlier badge wins this group',
  duplicate: 'An earlier badge uses the same image',
  limit: 'After the nine-image limit'
}
