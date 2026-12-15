<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { X } from '@lucide/vue'

defineProps<{ title: string }>()
const emit = defineEmits<{ close: [] }>()
const dialog = ref<HTMLDialogElement>()
const backdrop = ref(false)

onMounted(() => dialog.value?.showModal())
onBeforeUnmount(() => dialog.value?.close())
</script>

<template>
  <dialog ref="dialog" class="be-modal" aria-labelledby="be-dialog-title" @cancel.prevent="emit('close')"
    @pointerdown="backdrop = $event.target === dialog"
    @click="backdrop && $event.target === dialog && emit('close')">
    <div class="be-modal-box">
      <header class="be-row be-between">
        <h2 id="be-dialog-title">{{ title }}</h2>
        <button type="button" class="be-icon" aria-label="Close dialog" @click="emit('close')"><X :size="18" /></button>
      </header>
      <div class="be-modal-content"><slot /></div>
      <footer v-if="$slots.footer" class="be-row be-between"><slot name="footer" /></footer>
    </div>
  </dialog>
</template>

<style scoped>
.be-modal {
  position: fixed; inset: 0; margin: auto; padding: 0; color: var(--color-fd-foreground);
  width: min(610px, calc(100vw - 32px)); max-width: none; max-height: 90dvh; overflow: visible;
  background: var(--be-panel); border: 1px solid var(--be-line); border-radius: 15px;
  box-shadow: 0 30px 100px rgb(0 0 0 / 28%);
}
.be-modal::backdrop { background: #08061285; backdrop-filter: blur(3px); }
.be-modal-box { display: flex; flex-direction: column; max-height: calc(90dvh - 2px); }
.be-modal-box > header { padding: 15px 20px; border-bottom: 1px solid var(--be-line); }
.be-modal-box > header h2 { font-size: 19px; }
.be-modal-content { overflow: auto; min-height: 0; padding: 20px; overscroll-behavior: contain; }
.be-modal-box > footer { flex-wrap: wrap; padding: 14px 20px; border-top: 1px solid var(--be-line); }
@media (max-width: 590px) {
  .be-modal { width: calc(100vw - 20px); max-height: 94dvh; }
  .be-modal-box { max-height: calc(94dvh - 2px); }
  .be-modal-box > header, .be-modal-box > footer, .be-modal-content { padding: 12px 14px; }
  .be-modal-box > header h2 { font-size: 17px; }
}
</style>
