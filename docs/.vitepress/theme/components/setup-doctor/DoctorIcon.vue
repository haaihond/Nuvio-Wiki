<script setup lang="ts">
const paths = {
  common: 'm12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-2.9-5.6 2.9 1.1-6.2L3 9.6l6.2-.9z',
  install: 'M12 3v12m-5-5 5 5 5-5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4',
  streams: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM17 14v6m-3-3h6',
  playback: 'M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm5 4 6 4-6 4z',
  tracks: 'M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Zm2 6h2m4 0h6M6 15h6m4 0h2',
  sync: 'M4 10a8 8 0 0 1 14-4l2 2m0-5v5h-5m5 6a8 8 0 0 1-14 4l-2-2m0 5v-5h5',
  connection: 'M2 8a16 16 0 0 1 20 0M5 12a11 11 0 0 1 14 0m-11 4a6.5 6.5 0 0 1 8 0m-4 4h.01',
  check: 'm4 12 5 5L20 6',
  right: 'm9 5 7 7-7 7',
  back: 'M20 12H4m7-7-7 7 7 7',
  external: 'M6 18 18 6M7 6h11v11',
  status: 'M2 12h5l3-9 4 18 3-9h5',
  guide: 'M12 6C9 4 6 3.5 2 4v15c4-.5 7 0 10 2 3-2 6-2.5 10-2V4c-4-.5-7 0-10 2Zm0 0v15',
  reset: 'M3 11a9 9 0 1 1 2.4 7.1M3 5v6h6',
  search: 'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0ZM16 16l5 5',
  clear: 'm6 6 12 12M6 18 18 6',
  copy: 'M9 8h10a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2Zm7-4a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v11',
  edit: 'm4 16 12-12a2.8 2.8 0 1 1 4 4L8 20l-5 1zM14 6l4 4',
  info: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0Zm-10 5v-5m0-5h.01',
  lock: 'M6 10h12a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2Zm1 0V7a5 5 0 0 1 10 0v3m-5 4v3'
}
defineProps<{ name: keyof typeof paths }>()
</script>

<template>
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"
    stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">
    <path :d="paths[name]" />
  </svg>
</template>
