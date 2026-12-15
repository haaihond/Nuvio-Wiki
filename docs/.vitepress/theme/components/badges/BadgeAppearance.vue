<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Check, ChevronDown, ImagePlus } from '@lucide/vue'
import BadgeChip from './BadgeChip.vue'
import { palette, styleFor, templateNames, templates } from './model'
import {
  androidColorAlpha, androidColorToHex, withAndroidColorAlpha, withAndroidColorHex,
  type BadgeIssue, type EditorBadge
} from '../badgeEditorUtils'

const props = defineProps<{ badge: EditorBadge, issues: BadgeIssue[], allowUrl: string }>()
const emit = defineEmits<{ update: [patch: Partial<EditorBadge>, field?: string], allow: [url: string] }>()
const colors = [
  { id: 'tagColor', name: 'Fill' },
  { id: 'borderColor', name: 'Border' },
  { id: 'textColor', name: 'Text' }
] as const
const issue = (field: string) => props.issues.find(i => i.field === field)
const failed = ref('')
const gallery = ref(false)
const loaded = ref(false)
const url = computed(() => props.badge.imageURL.trim())
const canLoad = computed(() => {
  try {
    const value = new URL(url.value)
    return /^https?:$/.test(value.protocol) && !value.username && !value.password
  } catch { return false }
})
const needsApproval = computed(() => canLoad.value && !templateNames.has(url.value) && props.allowUrl !== url.value)
watch(url, () => { failed.value = ''; loaded.value = false })
function changeImage(imageURL: string) {
  emit('update', { imageURL })
  gallery.value = false
}
</script>

<template>
  <div class="be-stack">
    <div class="style-sample">
      <div class="be-swatch">
        <BadgeChip :badge="badge" :allow-url="allowUrl" @failed="failed = $event" @loaded="loaded = true; failed = ''" />
      </div>
      <div class="be-stack palette">
        <span class="be-label">Color presets</span>
        <div class="be-row">
          <button v-for="[label, value] of palette" :key="value" class="paint" type="button" :aria-label="'Use ' + label.toLowerCase() + ' preset'"
            :aria-pressed="badge.borderColor.toUpperCase() === value" :title="label"
            :style="{ '--paint': androidColorToHex(value) }" @click="emit('update', { ...styleFor(value), tagStyle: 'filled' })">
            <Check v-if="badge.borderColor.toUpperCase() === value" :size="14" />
          </button>
        </div>
      </div>
    </div>

    <div class="be-stack image-tools">
      <div class="be-row be-between">
        <label class="be-label" for="be-image-url">Image URL</label>
        <button type="button" class="be-row be-link" :aria-expanded="gallery" @click="gallery = !gallery">
          <ImagePlus :size="15" /> {{ gallery ? 'Close library' : 'Choose image' }}
        </button>
      </div>
      <div v-if="gallery" class="gallery">
        <button v-for="item in templates" :key="item.id" type="button" :aria-label="'Use ' + item.name + ' image'" :aria-pressed="url === item.imageURL"
          @click="changeImage(item.imageURL)"><BadgeChip :badge="item" /></button>
      </div>
      <input id="be-image-url" name="imageURL" class="be-input be-mono" type="url" autocomplete="off" spellcheck="false"
        :value="badge.imageURL" placeholder="https://example.com/badge.png"
        @input="emit('update', { imageURL: ($event.target as HTMLInputElement).value.trim() }, 'imageURL')" />
      <p v-if="issue('imageURL')" class="be-warn">{{ issue('imageURL')?.message }}</p>
      <p v-if="needsApproval" class="be-muted">
        Showing text only. <button class="be-link" type="button" @click="emit('allow', url)">Load external image</button>
      </p>
      <p v-else-if="failed && failed === url" class="be-muted">Image unavailable. Showing a text preview. Your URL will still export.</p>
      <p v-else-if="!url" class="be-muted">Pick an image above or paste a direct link to a PNG, SVG or GIF.</p>
      <p v-else-if="loaded" class="be-muted">Images keep their original colors. Text color only affects text labels.</p>
      <p v-else-if="canLoad" class="be-muted">Loading the image…</p>
    </div>

    <div class="be-row be-between">
      <span class="be-label">Background</span>
      <div class="be-segment" role="group" aria-label="Background">
        <button type="button" :aria-pressed="badge.tagStyle.toLowerCase() === 'filled'" @click="emit('update', { tagStyle: 'filled' })">Filled</button>
        <button type="button" :aria-pressed="badge.tagStyle.toLowerCase() !== 'filled'" @click="emit('update', { tagStyle: 'none' })">Outline</button>
      </div>
    </div>

    <div class="color-grid">
      <div v-for="{ id, name } in colors" :key="id" class="color-cell">
        <label class="be-label" :for="'be-' + id">{{ name }}</label>
        <div class="be-row">
          <input type="color" class="be-picker" :aria-label="name + ' color'" :value="androidColorToHex(badge[id])"
            @input="emit('update', { [id]: withAndroidColorHex(badge[id], ($event.target as HTMLInputElement).value) }, id)" />
          <input :id="'be-' + id" type="text" class="be-input be-mono" :name="id" :aria-label="name + ' hex color'"
            :value="badge[id]" spellcheck="false" :aria-invalid="issue(id)?.severity === 'error'" placeholder="#AARRGGBB"
            @input="emit('update', { [id]: ($event.target as HTMLInputElement).value.trim() }, id)" />
        </div>
        <label class="be-row be-muted">
          <input type="range" min="0" max="100" :aria-label="name + ' opacity'" :value="androidColorAlpha(badge[id])"
            @input="emit('update', { [id]: withAndroidColorAlpha(badge[id], Number(($event.target as HTMLInputElement).value)) }, id)" />
          <output>{{ androidColorAlpha(badge[id]) }}%</output>
        </label>
        <p v-if="issue(id)" :class="issue(id)?.severity === 'error' ? 'be-error' : 'be-warn'">{{ issue(id)?.message }}</p>
      </div>
    </div>

    <details class="be-fold" :open="Boolean(issue('tagStyle') && badge.tagStyle !== 'none')">
      <summary>Raw style <ChevronDown :size="15" /></summary>
      <label class="be-field">
        Fill style
        <input type="text" class="be-input" name="tagStyle" :value="badge.tagStyle"
          @input="emit('update', { tagStyle: ($event.target as HTMLInputElement).value }, 'tagStyle')" />
      </label>
      <span class="be-muted">Only “filled” applies a background. In eight-digit colors (#AARRGGBB), the first two digits set opacity.</span>
    </details>
  </div>
</template>

<style scoped>
.style-sample { display: grid; grid-template-columns: minmax(112px, 30%) 1fr; gap: 18px; align-items: center; }
.be-swatch { display: flex; justify-content: center; align-items: center; min-height: 85px; padding: 14px; border-radius: 10px; background: #161423; }
.palette.be-stack { gap: 8px; }
.palette > div { flex-wrap: wrap; gap: 7px; }
.paint {
  display: grid; place-items: center; border-radius: 50%; width: 25px; aspect-ratio: 1;
  color: #141322; border: 1px solid #20202525; background: var(--paint);
}
.paint[aria-pressed="true"], .paint:hover { outline: 1.5px solid var(--color-fd-foreground); outline-offset: 2px; }
.image-tools.be-stack { gap: 5px; }
.gallery {
  background: #161423; border-radius: 9px; display: flex; gap: 8px; padding: 14px;
  max-height: 220px; overflow-y: auto; flex-wrap: wrap; margin-bottom: 5px;
}
.gallery button { display: flex; border-radius: 6px; max-width: 100%; }
.gallery button:hover, .gallery [aria-pressed="true"] { outline: 1px solid white; outline-offset: 2px; }
.color-grid { display: grid; gap: 14px; grid-template-columns: repeat(auto-fit, minmax(154px, 1fr)); }
.color-cell { display: grid; gap: 7px; align-content: start; }
.color-cell .be-input { padding-inline: 8px; }
.color-cell input[type="range"] { flex: 1; width: 0; cursor: pointer; }
.color-cell output { min-width: 4.5ch; text-align: right; font-variant-numeric: tabular-nums; }
@container be-edit (max-width: 436px) {
  .style-sample { grid-template-columns: minmax(0, 1fr); gap: 10px; }
  .palette > div { display: grid; grid-template-columns: repeat(11, minmax(0, 1fr)); gap: 6px; }
  .paint { width: min(100%, 28px); }
  .color-grid { grid-template-columns: minmax(0, 1fr); }
}
</style>
