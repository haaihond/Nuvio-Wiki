export type FilterOption = { value: string; label: string }

export const TARGET_OPTIONS: FilterOption[] = [
  { value: 'universal', label: 'Multiple devices' },
  { value: 'android-tv', label: 'Android TV' },
  { value: 'android-mobile', label: 'Android Mobile' },
  { value: 'ios', label: 'iPhone / iPad' },
  { value: 'desktop', label: 'Desktop' },
  { value: 'webos', label: 'webOS TV' },
]

export const LANGUAGE_OPTIONS: FilterOption[] = [
  { value: 'original', label: 'Original language' },
  { value: 'en', label: 'English' },
  { value: 'nl', label: 'Dutch' },
  { value: 'ja', label: 'Japanese' },
  { value: 'de', label: 'German' },
  { value: 'fr', label: 'French' },
  { value: 'es', label: 'Spanish' },
  { value: 'it', label: 'Italian' },
  { value: 'pt', label: 'Portuguese' },
  { value: 'none', label: 'None' }
]

export const PLAYER_ENGINE_OPTIONS: FilterOption[] = [
  { value: 'auto', label: 'Automatic' },
  { value: 'exoplayer', label: 'ExoPlayer' },
  { value: 'mpv', label: 'libmpv' },
  { value: 'external', label: 'External player' }
]

export function optionLabel(options: FilterOption[], id: string) {
  return options.find(option => option.value === id)?.label ?? id
}
