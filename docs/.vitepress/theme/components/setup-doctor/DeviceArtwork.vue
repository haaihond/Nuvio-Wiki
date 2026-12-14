<script setup lang="ts">
import { useId } from 'vue'
import type { PlatformId } from './core'

defineProps<{ id: PlatformId }>()
const uid = 'screen-' + useId()
const palettes = {
  'android-tv': ['#113d89', '#208ee6', '#31dcac'],
  'android-mobile': ['#085947', '#0fb28b', '#a8ef8f'],
  ios: ['#5b1b97', '#bb4bd3', '#ff9778'],
  windows: ['#073b9a', '#217eea', '#59d5ff'],
  tizen: ['#1e2c89', '#645af6', '#42d4ff'],
  webos: ['#72104b', '#e13d79', '#ffc580'],
  macos: ['#482199', '#8556f4', '#78a4fe'],
  linux: ['#271951', '#803d92', '#ef9964']
}
</script>

<template>
  <svg class="device-art" viewBox="0 0 128 84" fill="none" aria-hidden="true">
    <defs>
      <linearGradient :id="uid + '-color'" x1="0" y1="1" x2="1" y2="0">
        <stop :stop-color="palettes[id][0]" />
        <stop offset=".58" :stop-color="palettes[id][1]" />
        <stop offset="1" :stop-color="palettes[id][2]" />
      </linearGradient>
      <linearGradient :id="uid + '-edge'" x1="0" y1="0" x2=".95" y2="1">
        <stop stop-color="#656978" /><stop offset=".52" stop-color="#191923" /><stop offset="1" stop-color="#333542" />
      </linearGradient>
      <linearGradient :id="uid + '-metal'">
        <stop stop-color="#8f96a9" /><stop offset=".23" stop-color="#d5d9e3" /><stop offset=".8" stop-color="#b0b6c4" /><stop offset="1" stop-color="#8d94a6" />
      </linearGradient>
      <symbol :id="uid" viewBox="0 0 100 60" preserveAspectRatio="none">
        <path :fill="'url(#' + uid + '-color)'" d="M0 0h100v60H0z" />
        <path fill="#fff" opacity=".19" d="M0 0h74C56 9 63 48 0 41z" />
        <path fill="#09032f" opacity=".22" d="M0 30C35 36 47 7 100 21v39H0z" />
        <path :fill="'url(#' + uid + '-color)'" d="M0 48C32 65 67 42 100 6v54H0z" />
        <path fill="#fff" opacity=".21" d="M16 60C70 53 73 31 100 31v29z" />
      </symbol>
    </defs>

    <ellipse cx="64" cy="77" rx="50" ry="3" fill="currentColor" opacity=".07" />
    <g v-if="id === 'android-tv' || id === 'tizen' || id === 'webos'">
      <path v-if="id === 'webos'" d="M53 63h22l1 7 19 4v2H33v-2l19-4z" :fill="'url(#' + uid + '-metal)'" />
      <path v-else d="m27 62-6 13h5l7-13zm74 0 6 13h-5l-7-13z" fill="#464854" />
      <rect x="10" y="6" width="108" height="61" rx="3.5" :fill="'url(#' + uid + '-edge)'" />
      <use :href="'#' + uid" x="13" y="9" width="102" height="54" />
      <path d="M61 65h6" stroke="#9698a3" stroke-linecap="round" />
      <g v-if="id === 'android-tv'" transform="rotate(12 105 53)">
        <rect x="99" y="32" width="16" height="45" rx="7" fill="#242633" stroke="#707482" />
        <circle cx="107" cy="45" r="5" stroke="#737789" stroke-width="2.5" />
        <circle cx="107" cy="45" r="2" fill="#999fae" />
        <circle cx="104" cy="55" r="1.5" fill="#fff" /><circle cx="110" cy="55" r="1.5" fill="#fff" />
        <path d="M104 61v5m6-5v5" stroke="#777b8e" stroke-width="2.5" stroke-linecap="round" />
      </g>
      <g v-else-if="id === 'tizen'">
        <path d="M13 44h102v19H13z" fill="#171035" opacity=".52" />
        <rect v-for="i in 6" :key="i" :x="7 + i * 14" y="49" width="12" height="9" rx="1.6"
          :fill="['#af7cff', '#41dfc5', '#f65991', '#fff', '#46a3ff', '#eeb759'][i-1]" />
      </g>
      <g v-else>
        <path d="M21 57l7-13h16l-7 13z" fill="#75deca" /><path d="M39 57l7-13h16l-7 13z" fill="#ffbc5f" />
        <path d="M57 57l7-13h16l-7 13z" fill="#986af9" /><path d="M75 57l7-13h16l-7 13z" fill="#60b5fc" />
      </g>
    </g>

    <g v-else-if="id === 'android-mobile' || id === 'ios'">
      <rect x="25" y="8" width="67" height="65" rx="6" :fill="'url(#' + uid + '-edge)'" />
      <use :href="'#' + uid" x="29" y="12" width="59" height="57" />
      <rect x="67" y="16" width="35" height="61" rx="7" fill="#171921" stroke="#777b8a" stroke-width="1.5" />
      <rect x="70" y="19" width="29" height="55" rx="4" :fill="'url(#' + uid + '-color)'" />
      <circle cx="84.5" cy="45" r="13" fill="#fff" opacity=".18" />
      <circle cx="84.5" cy="52" r="12" :fill="palettes[id][0]" opacity=".4" />
      <rect v-if="id === 'ios'" x="79" y="20" width="11" height="3" rx="1.5" fill="#171921" />
      <circle v-else cx="84.5" cy="22" r="1.5" fill="#171921" />
      <path d="M78 71h13" stroke="white" stroke-width="1.4" stroke-linecap="round" />
    </g>

    <g v-else-if="id === 'windows'">
      <path d="M57 59h14l2 12 13 3v2H42v-2l13-3z" :fill="'url(#' + uid + '-metal)'" />
      <rect x="13" y="6" width="102" height="58" rx="4" :fill="'url(#' + uid + '-edge)'" />
      <use :href="'#' + uid" x="16" y="9" width="96" height="51" />
      <path d="M53 23h10v10H53zm12 0h10v10H65zM53 35h10v10H53zm12 0h10v10H65z" fill="white" />
    </g>

    <g v-else>
      <rect x="17" y="10" width="94" height="60" rx="5" :fill="'url(#' + uid + '-edge)'" stroke="#9399aa" />
      <use :href="'#' + uid" x="21" y="14" width="86" height="51" />
      <path d="M5 68h118v3c0 3-5 5-10 5H15c-5 0-10-2-10-5z" :fill="'url(#' + uid + '-metal)'" />
      <path d="M53 68h22c0 2-1 3-3 3H56c-2 0-3-1-3-3" fill="#81879a" />
      <g v-if="id === 'linux'">
        <rect x="36" y="21" width="56" height="37" rx="3.5" fill="#1e1932" />
        <path d="M36 28h56" stroke="#514b64" />
        <circle v-for="i in 3" :key="i" :cx="36 + i * 5" cy="24.5" r="1.3" :fill="['#fc8494','#ffcb71','#6cdbab'][i-1]" />
        <path d="m45 36 5 4-5 4m9 0h8" stroke="#efefff" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" />
      </g>
      <g v-else>
        <path d="M56 14h16c0 3-1 4-3 4H59c-2 0-3-1-3-4" fill="#191923" />
        <rect x="38" y="54" width="52" height="9" rx="3" fill="white" opacity=".4" />
        <rect v-for="i in 7" :key="i" :x="34 + i * 7" y="56" width="5" height="5" rx="1.5"
          :fill="['#60c4ff','#f4f4fa','#62ed9e','#ff8771','#f5e381','#c7b1ff','#5b59f3'][i-1]" />
      </g>
    </g>
  </svg>
</template>
