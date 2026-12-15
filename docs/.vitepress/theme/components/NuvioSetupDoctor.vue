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
    if (root.value && root.value.getBoundingClientRect().top < 120) root.value.scrollIntoView({ block: 'start', behavior: 'instant' })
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
  <div ref="root" class="wiki-tool not-prose setup-doctor">
    <header class="doctor-heading">
      <div class="heading">
        <h1>Setup Doctor</h1>
        <p class="tool-muted">Find a fix for setup, playback or sync problems in Nuvio.</p>
      </div>
      <div class="tool-group">
        <a class="tool-btn tool-btn--sm" :href="withBase(siteRoutes.status)" target="_blank" rel="noopener noreferrer">
          <Icon name="status" />Service status
        </a>
        <a class="tool-btn tool-btn--sm" :href="withBase(siteRoutes.troubleshooting)" target="_blank" rel="noopener noreferrer">
          <Icon name="guide" />Troubleshooting
        </a>
      </div>
    </header>

    <nav aria-label="Setup Doctor progress" class="progress">
      <ol>
        <li v-for="(label, index) in stages" :key="label">
          <button type="button" :disabled="stage === label || index > lastStage" :aria-current="stage === label ? 'step' : undefined"
            :class="{ complete: index < stages.indexOf(stage) }" @click="goTo(label)">
            <span aria-hidden="true">
              <Icon v-if="index < stages.indexOf(stage)" name="check" />
              <template v-else>{{ index + 1 }}</template>
            </span>
            {{ label }}
          </button>
        </li>
      </ol>
    </nav>

    <section v-if="stage === 'Device'" class="tool-stack" aria-labelledby="doctor-heading">
      <div class="heading">
        <h2 id="doctor-heading" ref="heading" tabindex="-1">Which device runs Nuvio?</h2>
        <p class="tool-muted">If you use a streaming stick, choose the stick rather than the TV.</p>
      </div>
      <div class="devices">
        <button v-for="device in platforms" :key="device.id" type="button" class="tool-panel device"
          :aria-current="platform?.id === device.id ? 'true' : undefined" @click="choosePlatform(device)">
          <DeviceArtwork :id="device.id" />
          <span>
            <strong>{{ device.label }}</strong>
            <span class="tool-hint">{{ device.detail }}</span>
          </span>
          <Icon v-if="platform?.id === device.id" name="check" class="selected" />
        </button>
      </div>
      <p class="note tool-hint">
        <Icon name="info" />
        <span>Not sure? <a :href="withBase(siteRoutes.installation)" target="_blank" rel="noopener noreferrer">Compare installation guides</a>.</span>
      </p>
    </section>

    <div v-if="platform" v-show="stage !== 'Device'" :class="{ workspace: inDiagnosis }">
      <div class="tool-stack">
        <section v-if="stage === 'Issue'" class="tool-stack" aria-labelledby="doctor-heading">
          <div class="spread tool-group">
            <h2 id="doctor-heading" ref="heading" tabindex="-1">What’s going wrong?</h2>
            <button type="button" class="tool-btn tool-btn--sm" :aria-label="'Change device: ' + platform.label" @click="goTo('Device')">
              {{ platform.label }} <Icon name="edit" />
            </button>
          </div>

          <div class="picker">
            <div class="categories" role="group" aria-label="Browse issues">
              <button v-for="(label, id) in categories" :key="id" type="button"
                :aria-pressed="!query.trim() && category === id" @click="category = id; query = ''">
                <Icon :name="id" />{{ label }}
              </button>
            </div>

            <div class="tool-stack">
              <div class="search">
                <Icon name="search" />
                <input ref="search" v-model="query" type="search" class="tool-input" aria-label="Search all issues"
                  placeholder="Search issues, e.g. black screen" autocomplete="off" spellcheck="false"
                  maxlength="100" @keydown.esc="clearSearch" />
                <button v-if="query" type="button" class="tool-btn tool-btn--quiet tool-btn--sm" aria-label="Clear search" @click="clearSearch">
                  <Icon name="clear" />
                </button>
              </div>
              <label v-if="!query.trim()" class="category-select">Browse
                <select v-model="category" class="tool-input" aria-label="Browse issues">
                  <option v-for="(label, id) in categories" :key="id" :value="id">{{ label }}</option>
                </select>
              </label>
              <p v-if="query.trim()" class="tool-hint" role="status">
                {{ matches.length }} {{ matches.length === 1 ? 'match' : 'matches' }} across all categories
              </p>

              <div v-if="matches.length" class="rows">
                <button v-for="item in matches" :key="item.id" type="button" class="row issue"
                  :aria-current="issue?.id === item.id ? 'true' : undefined" @click="chooseIssue(item)">
                  <span><strong>{{ item.label }}</strong><span class="tool-hint">{{ item.hint }}</span></span>
                  <Icon :name="issue?.id === item.id ? 'check' : 'right'" />
                </button>
              </div>
              <div v-else class="tool-panel tool-stack">
                <div class="heading">
                  <h3>No matching issues</h3>
                  <p class="tool-muted">Try a shorter phrase like “login” or “subtitles”.</p>
                </div>
                <div>
                  <button type="button" class="tool-btn" @click="clearSearch">Clear search</button>
                </div>
              </div>

              <p class="tool-hint">
                Issue missing? Tell the wiki maintainer on
                <template v-for="(contact, i) in contacts" :key="contact.label">
                  {{ i ? ' or ' : ' ' }}<a :href="contact.href" target="_blank" rel="noopener noreferrer">{{ contact.label }}</a>
                </template>.
                Leave out account details and private links.
              </p>
            </div>
          </div>
        </section>

        <template v-if="issue && report">
          <DoctorStatus v-if="inDiagnosis && (issue.id === 'login' || issue.id === 'nothing-loads')" :key="issue.id" />
          <section v-if="stage === 'Checks' && visit" :key="visit.check.id" aria-labelledby="doctor-heading" class="tool-stack">
            <div class="heading">
              <p class="tool-hint">Check {{ checkIndex + 1 }} · {{ issue.label }}</p>
              <h2 id="doctor-heading" ref="heading" tabindex="-1">{{ visit.check.prompt }}</h2>
              <p class="tool-muted">{{ visit.check.hint }}</p>
            </div>
            <div class="rows">
              <button v-for="([label], index) in visit.check.options" :key="label" type="button" class="row answer"
                :aria-current="index === visit.selected ? 'true' : undefined" @click="choose(index)">
                <span>{{ label }}</span><Icon :name="index === visit.selected ? 'check' : 'right'" />
              </button>
            </div>
          </section>

          <section v-else-if="stage === 'Next steps' && result" class="tool-stack" aria-labelledby="doctor-heading">
            <div class="heading">
              <h2 id="doctor-heading" ref="heading" tabindex="-1">{{ result.title }}</h2>
              <p class="tool-muted">{{ result.reason }}</p>
            </div>
            <ol class="prescription">
              <li v-for="(step, i) in result.steps" :key="step"><span aria-hidden="true">{{ i + 1 }}</span>{{ step }}</li>
            </ol>
            <div class="tool-group">
              <a class="tool-btn tool-btn--primary" :href="guideUrl(result.guide[1])" target="_blank" rel="noopener noreferrer">
                {{ result.guide[0] }}<Icon name="external" />
              </a>
              <button type="button" class="tool-btn" @click="copySteps">
                <Icon :name="copyState === 'copied' ? 'check' : 'copy'" />
                <span aria-live="polite">{{ copyState === 'copied' ? 'Copied' : 'Copy steps' }}</span>
              </button>
              <a v-if="result.id === 'platform-install'" class="tool-btn" :href="platform.release"
                target="_blank" rel="noopener noreferrer">Official release downloads <Icon name="external" /></a>
            </div>
            <label v-if="copyState === 'manual'" class="heading">
              Copy these steps manually:
              <textarea ref="manualCopy" class="tool-input" readonly rows="6" :value="stepText" />
            </label>
            <p class="note tool-hint"><Icon name="lock" />Keep API keys, passwords, pairing codes and private manifest URLs out of support requests.</p>
          </section>

          <DoctorFeedback v-if="result" v-show="stage === 'Next steps'" :key="sessionKey"
            :platform="platform" :issue="issue" :diagnosis="report">
            <template v-for="(contact, i) in contacts" :key="contact.label">
              {{ i ? ' or ' : ' ' }}<a :href="contact.href" target="_blank" rel="noopener noreferrer">{{ contact.label }}</a>
            </template>.
          </DoctorFeedback>
        </template>

        <nav class="tool-group spread controls" aria-label="Change selections">
          <button type="button" class="tool-btn tool-btn--quiet" @click="back"><Icon name="back" />Back</button>
          <button type="button" class="tool-btn tool-btn--quiet" @click="reset"><Icon name="reset" />Start over</button>
        </nav>
      </div>

      <aside v-if="issue && inDiagnosis" class="tool-stack review" aria-label="Your setup">
        <h3>Your setup</h3>
        <div class="rows">
          <button type="button" class="row" @click="goTo('Device')">
            <span><span class="tool-hint">Device</span><strong>{{ platform.label }}</strong></span>
            <Icon name="edit" />
          </button>
          <button type="button" class="row" @click="goTo('Issue')">
            <span><span class="tool-hint">Issue</span><strong>{{ issue.label }}</strong></span>
            <Icon name="edit" />
          </button>
          <button v-for="({ check, selected }, index) in answered" :key="check.id" class="row" type="button" @click="goTo('Checks', index)">
            <span><span class="tool-hint">{{ check.prompt }}</span><strong>{{ check.options[selected!][0] }}</strong></span>
            <Icon name="edit" />
          </button>
        </div>
      </aside>
    </div>

    <footer class="tool-hint">A community guide, not official Nuvio support.</footer>
  </div>
</template>

<style scoped src="./setup-doctor/doctor.css"></style>
