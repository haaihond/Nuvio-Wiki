<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Globe, Speaker, Waves, Film, AudioLines, Monitor } from '@lucide/vue'
import { androidColorToCss, type EditorBadge } from '../badgeEditorUtils'
import { templateNames } from './model'

const props = defineProps<{ badge: EditorBadge, allowUrl?: string, local?: boolean }>()
const emit = defineEmits<{ failed: [url: string], loaded: [url: string] }>()
const url = computed(() => props.badge.imageURL.trim())
const name = computed(() => templateNames.get(url.value) || props.badge.name || 'Badge')
const success = ref(false)
const failed = ref(false)
const icon = computed(() => {
  switch (props.badge.groupId) {
    case 'source': return Globe
    case 'channels': return Speaker
    case 'audio': return AudioLines
    case 'visual': return Film
    case 'codec': return Waves
    default: return Monitor
  }
})
// Never make arbitrary requests simply by opening an imported JSON file.
const authorized = computed(() => !props.local && (
  templateNames.has(url.value) ||
  (props.allowUrl === url.value && /^https?:\/\//i.test(url.value))
))
watch([url, authorized], () => { success.value = false; failed.value = false })
const colors = computed(() => ({
  borderColor: androidColorToCss(props.badge.borderColor),
  backgroundColor: props.badge.tagStyle.toLowerCase() === 'filled' ? androidColorToCss(props.badge.tagColor) : 'transparent',
  color: props.badge.textColor ? androidColorToCss(props.badge.textColor) : 'white'
}))
</script>

<template>
  <span class="be-chip" :style="colors" :title="!success && !local ? 'Text preview: ' + name : name">
    <img v-if="authorized && !failed" v-show="success" :key="url" :src="url" :alt="name" referrerpolicy="no-referrer"
      @load="success = true; emit('loaded', url)" @error="failed = true; emit('failed', url)" />
    <template v-if="!success">
      <component :is="icon" v-if="badge.groupId !== 'resolution'" :size="14" aria-hidden="true" />
      <span>{{ name }}</span>
    </template>
  </span>
</template>

<style scoped>
.be-chip {
  display: inline-flex; gap: 5px; align-items: center; justify-content: center;
  min-height: 31px; min-width: 46px; max-width: 100%; padding: 4px 10px;
  line-height: 1.15; font-size: 13px; font-weight: 680; letter-spacing: -.025em;
  border: 1px solid; border-radius: 6px; background-clip: padding-box; white-space: nowrap;
}
.be-chip span { overflow: hidden; text-overflow: ellipsis; }
.be-chip img { display: block; margin: 0; width: auto; height: 20px; object-fit: contain; max-width: 100%; }
.be-chip svg { flex: none; }
@container be (max-width: 510px) {
  .be-chip { min-width: 0; padding: 4px 7px; min-height: 27px; font-size: 12px; }
  .be-chip img { height: 17px; }
}
@container be (max-width: 420px) {
  .be-chip svg { display: none; }
}
@container be (max-width: 346px) {
  .be-chip { padding-inline: 5px; font-size: 11px; }
}
</style>
