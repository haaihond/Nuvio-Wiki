<script setup lang="ts">
import { computed, nextTick, ref, shallowRef } from 'vue'
import { withBase } from 'vitepress'
import { siteRoutes } from '../../routes.mts'
import {
  categories, chooseAnswer, diagnose, findIssues, platforms,
  type Category, type Issue, type Platform
} from './setupDoctorData'
import DeviceArtwork from './setup-doctor/DeviceArtwork.vue'
import DoctorFeedback from './setup-doctor/DoctorFeedback.vue'
import DoctorStatus from './setup-doctor/DoctorStatus.vue'
import Icon from './setup-doctor/DoctorIcon.vue'

const stages = ['Device', 'Issue', 'Checks', 'Next steps'] as const
type Stage = typeof stages[number]
const contacts = [
  { label: 'Discord', href: 'https://discord.com/users/1111319111977406557' },
  { label: 'Reddit', href: 'https://www.reddit.com/r/Nuvio/comments/1uv9eka/the_setup_doctor_is_live/' }
]

const stage = ref<Stage>('Device')
const root = ref<HTMLElement>()
const heading = ref<HTMLElement>()
const search = ref<HTMLInputElement>()
const platform = shallowRef<Platform>()
const issue = shallowRef<Issue>()
const category = ref<Category>('common')
const query = ref('')
const answers = shallowRef<readonly number[]>([])
const checkIndex = ref(0)
const copyState = ref<'idle' | 'copied' | 'manual'>('idle')
const manualCopy = ref<HTMLTextAreaElement>()

const matches = computed(() => findIssues(category.value, query.value))
const report = computed(() => platform.value && issue.value
  ? diagnose(platform.value, issue.value, answers.value) : undefined)
const inDiagnosis = computed(() => stage.value === 'Checks' || stage.value === 'Next steps')
const visit = computed(() => report.value?.visits[checkIndex.value])
const result = computed(() => report.value?.result)
const answered = computed(() => report.value?.visits.slice(0, stage.value === 'Checks' ? checkIndex.value : answers.value.length) ?? [])
const lastStage = computed(() => result.value ? 3 : issue.value ? 2 : platform.value ? 1 : 0)
const sessionKey = computed(() => [platform.value?.id, issue.value?.id, ...answers.value].join(':'))

function goTo(next: Stage, index = 0) {
  stage.value = next
  checkIndex.value = index
  copyState.value = 'idle'
  nextTick(() => {
    root.value?.scrollIntoView({ block: 'start', behavior: 'instant' })
    heading.value?.focus({ preventScroll: true })
  })
}

function choosePlatform(device: Platform) {
  if (device.id !== platform.value?.id) {
    platform.value = device
    issue.value = undefined
    category.value = 'common'
    query.value = ''
    answers.value = []
  }
  goTo('Issue')
}

function chooseIssue(selected: Issue) {
  if (issue.value?.id !== selected.id) {
    issue.value = selected
    answers.value = []
  }
  goTo('Checks')
}

function choose(index: number) {
  answers.value = chooseAnswer(answers.value, checkIndex.value, index)
  if (report.value?.visits[checkIndex.value + 1]) goTo('Checks', checkIndex.value + 1)
  else goTo('Next steps')
}

function back() {
  if (stage.value === 'Next steps') goTo('Checks', answers.value.length - 1)
  else if (stage.value === 'Checks' && checkIndex.value > 0) goTo('Checks', checkIndex.value - 1)
  else goTo(stage.value === 'Issue' ? 'Device' : 'Issue')
}

function reset() {
  platform.value = undefined
  issue.value = undefined
  answers.value = []
  category.value = 'common'
  query.value = ''
  goTo('Device')
}

function clearSearch() {
  query.value = ''
  search.value?.focus()
}

function guideUrl(href: string) {
  return href.startsWith('/') ? withBase(href) : href
}

const stepText = computed(() => {
  const fix = result.value
  if (!fix) return ''
  return [
    'Nuvio Setup Doctor: ' + platform.value?.label + ' / ' + issue.value?.label,
    fix.title,
    ...fix.steps.map((step, index) => (index + 1) + '. ' + step),
    new URL(fix.guide[1], 'https://nuvio.wiki').href,
    ...(fix.id === 'platform-install' && platform.value ? [platform.value.release] : [])
  ].join('\n')
})

async function copySteps() {
  const key = sessionKey.value
  try {
    await navigator.clipboard.writeText(stepText.value)
    if (sessionKey.value === key) copyState.value = 'copied'
  } catch {
    if (sessionKey.value !== key) return
    copyState.value = 'manual'
    await nextTick()
    manualCopy.value?.select()
  }
}
</script>

<template>
  <main ref="root" class="setup-doctor">
    <header class="doctor-heading">
      <div class="wordmark">
        <svg class="logo" viewBox="0 0 48 48" fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="doctor-brand" x1="5" y1="0" x2="44" y2="48" gradientUnits="userSpaceOnUse">
              <stop stop-color="#9586ff" /><stop offset=".52" stop-color="#753de9" /><stop offset="1" stop-color="#5212c7" />
            </linearGradient>
          </defs>
          <rect x="1" y="1" width="46" height="46" rx="14" fill="url(#doctor-brand)" />
          <path d="M16 12h-3a2 2 0 0 0-2 2v5a9 9 0 0 0 18 0v-5a2 2 0 0 0-2-2h-3m-4 16v1.5a8 8 0 0 0 16 0V26"
            stroke="white" stroke-width="2.7" stroke-linecap="round" />
          <circle cx="36" cy="22.5" r="3.5" stroke="white" stroke-width="2.5" />
          <path d="M18 15.5v7l6-3.5z" fill="#dbd0ff" />
        </svg>
        <h1>Setup Doctor</h1>
      </div>
      <div class="header-links">
        <a :href="withBase(siteRoutes.status)" target="_blank" rel="noopener noreferrer">
          <Icon name="status" /><span>Service status</span><Icon name="external" />
        </a>
        <a :href="withBase(siteRoutes.troubleshooting)" target="_blank" rel="noopener noreferrer">
          <Icon name="guide" />Full guide<Icon name="external" />
        </a>
      </div>
    </header>

    <nav aria-label="Setup Doctor progress" class="progress">
      <ol>
        <li v-for="(label, index) in stages" :key="label"
          :class="{ complete: index < stages.indexOf(stage), current: stage === label }">
          <button type="button" :disabled="stage === label || index > lastStage" :aria-current="stage === label ? 'step' : undefined"
            @click="goTo(label)">
            <span class="step-number" aria-hidden="true">
              <Icon v-if="index < stages.indexOf(stage)" name="check" />
              <template v-else>{{ index + 1 }}</template>
            </span>
            {{ label }}
          </button>
        </li>
      </ol>
    </nav>

    <section v-if="stage === 'Device'" aria-labelledby="doctor-heading">
      <h2 id="doctor-heading" ref="heading" tabindex="-1">Where are you using Nuvio?</h2>
      <p class="lead">Pick the device running the app. If you use a streaming stick, choose that instead of the TV.</p>
      <div class="devices">
        <button v-for="device in platforms" :key="device.id" type="button" class="device"
          :aria-current="platform?.id === device.id ? 'true' : undefined" @click="choosePlatform(device)">
          <DeviceArtwork :id="device.id" />
          <strong>{{ device.label }}</strong>
          <span>{{ device.detail }}</span>
          <Icon v-if="platform?.id === device.id" name="check" class="selected-mark" />
        </button>
      </div>
      <p class="hint-link">
        <Icon name="info" />
        <span>Not sure which one to pick? <a :href="withBase(siteRoutes.installation)" target="_blank" rel="noopener noreferrer">Check the installation guides</a>.</span>
      </p>
    </section>

    <div v-if="platform" :class="{ workspace: inDiagnosis }">
      <div class="primary">
        <section v-if="stage === 'Issue'" aria-labelledby="doctor-heading">
          <div class="issue-heading">
            <h2 id="doctor-heading" ref="heading" tabindex="-1">What do you need help with?</h2>
            <button class="device-link" type="button" :aria-label="`Change device: ${platform.label}`" @click="goTo('Device')">
              <DeviceArtwork :id="platform.id" /> {{ platform.label }} <Icon name="edit" />
            </button>
          </div>
          <div class="issue-picker">
            <div class="categories" role="group" aria-label="Browse issues">
              <button v-for="(label, id) in categories" :key="id" type="button"
                :aria-pressed="!query.trim() && category === id" @click="category = id; query = ''">
                <Icon :name="id" />{{ label }}
              </button>
            </div>

            <div class="issues">
              <div class="search">
                <Icon name="search" />
                <input ref="search" v-model="query" type="search" aria-label="Search all issues"
                  placeholder="Search issues, e.g. black screen" autocomplete="off" spellcheck="false"
                  maxlength="100" @keydown.esc="clearSearch" />
                <button v-if="query" type="button" aria-label="Clear search" @click="clearSearch"><Icon name="clear" /></button>
              </div>
              <label v-if="!query.trim()" class="category-select">Browse
                <select v-model="category" aria-label="Browse issues">
                  <option v-for="(label, id) in categories" :key="id" :value="id">{{ label }}</option>
                </select>
              </label>
              <p v-if="query.trim()" class="match-count" role="status">
                {{ matches.length }} {{ matches.length === 1 ? 'match' : 'matches' }} across all categories
              </p>
              <div v-if="matches.length" class="issue-list">
                <button v-for="item in matches" :key="item.id" type="button" class="issue"
                  :aria-current="issue?.id === item.id ? 'true' : undefined" @click="chooseIssue(item)">
                  <span>
                    <strong>{{ item.label }}</strong>
                    <small>{{ item.hint }}</small>
                  </span>
                  <Icon :name="issue?.id === item.id ? 'check' : 'right'" />
                </button>
              </div>
              <div v-else class="empty">
                <h3>No matching issues</h3>
                <p>Try a shorter phrase like “login” or “subtitles”.</p>
                <button type="button" class="text-action" @click="clearSearch">Clear search</button>
              </div>
              <p class="contact">
                Issue missing? Tell the wiki maintainer on
                <template v-for="(contact, i) in contacts" :key="contact.label">
                  {{ i ? ' or ' : ' ' }}<a :href="contact.href" target="_blank" rel="noopener noreferrer">{{ contact.label }}</a>
                </template>.
                Keep account details and private links out of your post.
              </p>
            </div>
          </div>
        </section>

        <template v-if="issue && report">
          <DoctorStatus v-if="inDiagnosis && (issue.id === 'login' || issue.id === 'nothing-loads')" :key="issue.id" />
          <section v-if="stage === 'Checks' && visit" :key="visit.check.id" aria-labelledby="doctor-heading">
            <h2 id="doctor-heading" ref="heading" tabindex="-1">{{ visit.check.prompt }}</h2>
            <p class="lead">{{ visit.check.hint }}</p>
            <div class="answers">
              <button v-for="([label], index) in visit.check.options" :key="label" type="button" class="answer"
                :aria-current="index === visit.selected ? 'true' : undefined" @click="choose(index)">
                <span>{{ label }}</span><Icon :name="index === visit.selected ? 'check' : 'right'" />
              </button>
            </div>
          </section>

          <section v-else-if="stage === 'Next steps' && result" aria-labelledby="doctor-heading">
            <h2 id="doctor-heading" ref="heading" tabindex="-1">{{ result.title }}</h2>
            <p class="lead">{{ result.reason }}</p>
            <div class="prescription">
              <ol>
                <li v-for="(step, i) in result.steps" :key="step"><span aria-hidden="true">{{ i + 1 }}</span>{{ step }}</li>
              </ol>
              <div class="result-actions">
                <a :href="guideUrl(result.guide[1])" target="_blank" rel="noopener noreferrer">
                  {{ result.guide[0] }}<Icon name="external" />
                </a>
                <button type="button" class="text-action" @click="copySteps">
                  <Icon :name="copyState === 'copied' ? 'check' : 'copy'" />
                  <span aria-live="polite">{{ copyState === 'copied' ? 'Copied' : 'Copy steps' }}</span>
                </button>
              </div>
              <a v-if="result.id === 'platform-install'" class="release-link" :href="platform.release"
                target="_blank" rel="noopener noreferrer">Official release downloads <Icon name="external" /></a>
              <label v-if="copyState === 'manual'" class="manual-copy">
                Copy these steps manually:
                <textarea ref="manualCopy" readonly rows="6" :value="stepText" />
              </label>
            </div>
            <p class="privacy"><Icon name="lock" />Keep API keys, passwords, pairing codes and private manifest URLs out of support requests.</p>
          </section>
          <DoctorFeedback v-if="result" v-show="stage === 'Next steps'" :key="sessionKey"
            :platform="platform" :issue="issue" :diagnosis="report">
            <template v-for="(contact, i) in contacts" :key="contact.label">
              {{ i ? ' or ' : ' ' }}<a :href="contact.href" target="_blank" rel="noopener noreferrer">{{ contact.label }}</a>
            </template>.
          </DoctorFeedback>
        </template>

        <nav v-if="stage !== 'Device'" class="controls" aria-label="Change selections">
          <button type="button" class="text-action" @click="back"><Icon name="back" />Back</button>
          <button type="button" class="text-action" @click="reset"><Icon name="reset" />Start over</button>
        </nav>
      </div>

      <aside v-if="issue && inDiagnosis" class="review" aria-label="Your setup">
        <h3>Your setup</h3>
        <button type="button" class="review-row" @click="goTo('Device')">
          <DeviceArtwork :id="platform.id" />
          <span><small>Device</small><strong>{{ platform.label }}</strong></span>
          <Icon name="edit" />
        </button>
        <button type="button" class="review-row" @click="goTo('Issue')">
          <span><small>Issue</small><strong>{{ issue.label }}</strong></span>
          <Icon name="edit" />
        </button>
        <button v-for="({ check, selected }, index) in answered" :key="check.id" class="review-row"
          type="button" @click="goTo('Checks', index)">
          <span><small>{{ check.prompt }}</small><strong>{{ check.options[selected!][0] }}</strong></span>
          <Icon name="edit" />
        </button>
      </aside>
    </div>
    <footer class="doctor-footer">
      <span>Community guide, not official Nuvio support.</span>
      <a :href="withBase(siteRoutes.troubleshooting)" target="_blank" rel="noopener noreferrer">Full troubleshooting guide <Icon name="external" /></a>
    </footer>
  </main>
</template>

<style scoped src="./setup-doctor/doctor.css"></style>
