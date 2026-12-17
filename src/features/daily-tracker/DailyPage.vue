<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { ArrowRight, BookOpen, CheckCircle2, ChevronDown, Clock3, LoaderCircle, LockKeyhole, NotebookPen, Undo2, WifiOff } from 'lucide-vue-next'
import { useRoute, useRouter } from 'vue-router'
import { useWorkspace } from '../../stores/workspace'
import { arDate, arNumber, dayDifference } from '../../utils/dates'
import type { Activity, ProgressStatus } from '../../types/domain'
import { groupActivities, type ActivityItem } from './groups'
import ProgressRing from '../../components/ui/ProgressRing.vue'
import ActivityRow from './ActivityRow.vue'

const route = useRoute()
const router = useRouter()
const store = useWorkspace()
const selectedDate = computed(() => String(route.params.date || store.today))
const day = computed(() => store.days.find(record => record.date === selectedDate.value))
const summary = computed(() => store.stats.summaries.find(item => item.date === selectedDate.value))
const future = computed(() => summary.value?.state === 'locked')
const editable = computed(() => Boolean(day.value && selectedDate.value === store.today && store.millisecondsLeft > 0))
const dayNumber = computed(() => store.challenge && day.value ? dayDifference(store.challenge.startDate, day.value.date) + 1 : 0)
const closed = ref<string[]>([])
const groups = computed(() => groupActivities(day.value))
const filters = { all: 'الكل', remaining: 'المتبقي', done: 'المكتمل' }
type Filter = keyof typeof filters
const filter = computed<Filter>(() => route.query.view === 'remaining' || route.query.view === 'done' ? route.query.view : 'all')
// Let users finish typing a number even when it crosses the filter threshold.
const editing = ref<ActivityItem>()
const visible = computed(() => {
  const categories = groups.value.map(group => ({
    ...group,
    items: group.items.filter(item => filter.value === 'all' || item.activity.id === editing.value?.activity.id ||
      (!item.skipped && item.done === (filter.value === 'done'))),
  })).filter(group => group.items.length)
  const first = categories.find(group => String(group.index) === route.query.group)
  return first ? [first, ...categories.filter(group => group !== first)] : categories
})
function showIssue() {
  const issue = document.querySelector<HTMLElement>('.sync-notice')
  issue?.scrollIntoView({ block: 'center' })
  issue?.querySelector('summary')?.focus({ preventScroll: true })
}
const undo = ref<{ activity: Activity; value: number; status: ProgressStatus }>()
const journal = ref<HTMLTextAreaElement>()
const list = ref<HTMLElement>()
const stateText = {
  idle: 'حفظ تلقائي', saving: 'جارٍ الحفظ', saved: 'تم الحفظ', offline: 'في انتظار الاتصال', error: 'لم يُحفظ التغيير',
}
watch([selectedDate, () => store.challenge?.id], () => {
  closed.value = []
  undo.value = undefined
  editing.value = undefined
})
watch(journal, el => { if (el && route.query.view === 'reflection') el.focus() })
function toggle(category: string) {
  closed.value = closed.value.includes(category) ? closed.value.filter(item => item !== category) : [...closed.value, category]
}
function select(view: Filter) {
  closed.value = []
  void router.replace({ query: view === 'all' ? {} : { view } })
}
async function change({ activity, entry }: ActivityItem, value: number, status: ProgressStatus = 'recorded') {
  if (!editable.value) return
  const previous = editing.value?.activity.id === activity.id ? editing.value.entry : entry
  undo.value = { activity, value: previous?.value ?? 0, status: previous?.status ?? 'recorded' }
  const focused = document.activeElement
  const siblings = Array.from(list.value?.querySelectorAll<HTMLElement>('.activity-heading[role=checkbox]') ?? [])
  const next = focused instanceof HTMLElement ? siblings[siblings.indexOf(focused) + 1] : undefined
  store.edit(activity, value, status)
  await nextTick()
  if (focused && !focused.isConnected) {
    const replacement = next?.isConnected ? next : list.value?.querySelector<HTMLElement>('.activity-row button:not(:disabled)')
    const target = replacement ?? list.value
    target?.focus({ preventScroll: true })
  }
}
function revert() {
  if (!undo.value || !editable.value) return
  const { activity, value, status } = undo.value
  store.edit(activity, value, status)
  undo.value = undefined
}
</script>

<template>
  <div class="page-intro">
    <div class="eyebrow"><BookOpen :size="17" />{{ dayNumber ? 'اليوم ' + arNumber(dayNumber) + ' من الرحلة' : 'رحلة الالتزام' }}</div>
    <h1>{{ selectedDate === store.today ? 'ورد اليوم' : 'الورد اليومي' }}</h1>
    <p v-if="day">{{ arDate(day.date) }}</p>
  </div>
  <section v-if="!day || future" class="card empty">
    <LockKeyhole :size="30" />
    <h2>{{ future ? 'هذا اليوم مغلق' : 'لا يوجد ورد لهذا اليوم' }}</h2>
    <p>{{ future && day ? 'يفتح الورد في ' + arDate(day.date) + ' بتوقيت الرحلة.' : 'اختر يومًا من تقويم الرحلة لعرض تفاصيله.' }}</p>
    <RouterLink :to="{ name: 'journey' }" class="button">تقويم الرحلة</RouterLink>
  </section>
  <div v-else-if="summary" class="tracker">
    <div v-if="!editable" class="notice"><LockKeyhole :size="17" /><p>هذا السجل للعرض فقط.</p>
      <RouterLink class="text-link" to="/journey"><ArrowRight :size="16" /> تقويم الرحلة</RouterLink>
    </div>
    <section class="daily-overview" aria-label="تقدّم الورد">
      <ProgressRing v-if="summary.eligible" :value="summary.completion" :size="64" label="إنجاز الورد" />
      <div class="daily-count">
        <strong v-if="summary.eligible">{{ arNumber(summary.completed) }} من {{ arNumber(summary.eligible) }} نشاطًا</strong>
        <strong v-else>لا أنشطة محتسبة</strong>
        <span v-if="editable" class="sync-label" :class="store.syncState" role="status">
          <WifiOff v-if="!store.online" :size="15" />
          <CheckCircle2 v-else-if="store.syncState === 'saved'" :size="15" />
          <LoaderCircle v-else-if="store.syncState === 'saving'" class="loading-spinner" :size="15" />
          <Clock3 v-else :size="15" />{{ stateText[store.syncState] }}
        </span>
      </div>
      <button v-if="store.unsaved.length" class="text-link" @click="showIssue">مراجعة التغييرات</button>
      <button v-else-if="undo && editable" class="text-link undo" :title="'تراجع عن تغيير ' + undo.activity.title" @click="revert"><Undo2 :size="17" /> تراجع</button>
      <div v-if="groups.length" class="filter-tabs" role="group" aria-label="تصفية الأنشطة">
        <button v-for="(name, key) in filters" :key="key" :aria-pressed="filter === key" @click="select(key)">
          {{ name }} <span v-if="key === 'remaining'">{{ arNumber(summary.eligible - summary.completed) }}</span>
        </button>
      </div>
    </section>
    <div v-if="summary.state === 'complete' && (!editable || !store.hasPending)" class="notice success"><CheckCircle2 :size="19" /> اكتمل ورد هذا اليوم.</div>
    <div ref="list" tabindex="-1" class="tracker-list">
      <div v-if="!visible.length" class="card empty">
        <p>{{ !groups.length ? 'لم تُضف أنشطة إلى هذا اليوم.' : filter === 'remaining' ? 'لا توجد أنشطة متبقية.' : 'لم تسجّل نشاطًا مكتملًا بعد.' }}</p>
        <button v-if="groups.length" class="text-link" @click="select('all')">عرض كل الأنشطة</button>
      </div>
      <section v-for="group in visible" :key="group.name" class="card category-card">
        <h2>
          <button class="category-toggle" :aria-expanded="!closed.includes(group.name)" :aria-controls="'category-' + group.index" @click="toggle(group.name)">
            <span class="section-icon" :class="group.tone"><component :is="group.icon" :size="20" /></span>
            {{ group.name }}
            <span class="group-count">
              <CheckCircle2 v-if="group.eligible && group.completed === group.eligible" :size="17" />
              {{ group.eligible ? arNumber(group.completed) + ' من ' + arNumber(group.eligible) : 'لا ينطبق' }}
            </span>
            <ChevronDown :size="18" />
          </button>
        </h2>
        <div v-show="!closed.includes(group.name)" :id="'category-' + group.index" class="activity-list">
          <ActivityRow v-for="item in group.items" :key="item.activity.id" v-bind="item" :editable="editable"
            @editing="active => editing = active ? item : undefined"
            @change="(value, status) => change(item, value, status)" />
        </div>
      </section>
    </div>
    <section class="card reflection">
      <header class="heading-group">
        <span class="section-icon gold"><NotebookPen :size="19" /></span>
        <div><h2>تأمّل اليوم</h2><p>مساحة خاصة بك، لا تظهر للرفقاء.</p></div>
      </header>
      <textarea v-if="editable" ref="journal" :value="day.reflection?.text" rows="4" maxlength="2000"
        placeholder="ما الذي أعانك على المداومة اليوم؟" aria-label="تأمّل اليوم" @input="store.reflect(($event.target as HTMLTextAreaElement).value)" />
      <p v-else class="preserve-line">{{ day.reflection?.text || 'لا يوجد تأمّل لهذا اليوم.' }}</p>
    </section>
  </div>
</template>

<style src="./tracker.css"></style>
