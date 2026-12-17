<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { BarChart3, BookOpen, ChevronLeft, ChevronRight, Sparkles } from 'lucide-vue-next'
import CompletionChart from '../../components/charts/CompletionChart.vue'
import ProgressRing from '../../components/ui/ProgressRing.vue'
import { useWorkspace } from '../../stores/workspace'
import { arDate, arNumber } from '../../utils/dates'
import { averageCompletion, percentage } from '../../utils/progress'

const store = useWorkspace()
const counts = computed(() => [
  ['أيام مكتملة', store.stats.completed], ['أيام جزئية', store.stats.partial], ['أيام فائتة', store.stats.missed],
  ['التتابع الحالي', store.stats.streak], ['أطول تتابع', store.stats.longest],
] as const)
const offset = ref(0)
watch(() => store.challenge?.id, () => { offset.value = 0 })
const recent = computed(() => {
  const end = store.stats.elapsed.length - offset.value
  return store.stats.elapsed.slice(Math.max(0, end - 7), end)
})
const dailyValues = computed(() => recent.value.map(day => day.eligible ? percentage(day.completion) : null))
const range = computed(() => {
  const first = recent.value[0]
  const last = recent.value.at(-1)
  const options = { day: 'numeric', month: 'short' } as const
  if (!first || !last) return ''
  return first === last ? arDate(first.date, options) : arDate(first.date, options) + ' – ' + arDate(last.date, options)
})
const weekly = computed(() => {
  const elapsed = store.stats.elapsed
  return Array.from({ length: Math.ceil(elapsed.length / 7) }, (_, index) => averageCompletion(elapsed.slice(index * 7, index * 7 + 7)))
})
const months = computed(() => {
  const map = new Map<string, typeof store.stats.elapsed>()
  for (const day of store.stats.elapsed) {
    const key = day.date.slice(0, 7)
    const days = map.get(key) ?? []
    days.push(day)
    map.set(key, days)
  }
  return [...map].map(([key, days]) => ({ label: arDate(key + '-01', { month: 'long', year: 'numeric' }), rate: averageCompletion(days) }))
})
const rate = (value: number | null) => value == null ? 'لا ينطبق' : arNumber(percentage(value)) + '٪'
</script>

<template>
  <div class="page-intro">
    <span class="eyebrow"><BarChart3 :size="17" /> {{ store.challenge?.name || 'رحلتي' }}</span>
    <h1>إحصائياتي</h1><p>ملخص وردك حتى اليوم، ولا يشمل الأيام القادمة.</p>
  </div>
  <div v-if="store.stats.eligibleDays.length" class="statistics">
    <section class="card stats-summary">
      <div class="heading-group">
        <ProgressRing :size="86" :value="store.stats.elapsedRate" label="متوسط الإنجاز" />
        <div><h2>متوسط الإنجاز</h2><p>على مدار {{ arNumber(store.stats.eligibleDays.length) }} يومًا</p></div>
      </div>
      <div class="stat-grid">
        <div v-for="[name, value] in counts" :key="name"><strong>{{ arNumber(value) }}</strong><span>{{ name }}</span></div>
      </div>
    </section>
    <details class="method">
      <summary>كيف يُحسب الإنجاز والتتابع؟</summary>
      <p>نحسب لكل نشاط نسبة ما أنجزته من هدفه حتى ١٠٠٪، ثم نحسب متوسط الأنشطة في اليوم ومتوسط الأيام. نستبعد الأنشطة التي لا تنطبق والأيام الخالية منها. يدخل اليوم الجاري في المتوسط، ويُحسب جزئيًا إذا بدأته ولم يكتمل.</p>
      <p>التتابع هو عدد الأيام المكتملة على التوالي. اليوم الجاري لا يقطع التتابع قبل انتهائه. لا تزيد النسبة بتجاوز الهدف، وتظهر الكمية كاملة في الإجماليات.</p>
    </details>
    <div class="two-columns">
      <section class="card">
        <header class="section-header">
          <div><h2>الإنجاز اليومي</h2><p class="muted">{{ range }}</p></div>
          <div v-if="store.stats.elapsed.length > 7" class="row-actions">
            <button class="icon-button" aria-label="الأيام السابقة" :disabled="offset + 7 >= store.stats.elapsed.length" @click="offset += 7"><ChevronRight :size="18" /></button>
            <button class="icon-button" aria-label="الأيام التالية" :disabled="offset === 0" @click="offset -= 7"><ChevronLeft :size="18" /></button>
          </div>
        </header>
        <CompletionChart title="نسبة الإنجاز اليومي" :labels="recent.map(day => arNumber(Number(day.date.slice(-2))))" :values="dailyValues" />
        <p class="muted">متوسط هذه الفترة {{ rate(averageCompletion(recent)) }}</p>
      </section>
      <section class="card">
        <h2>الإنجاز حسب الفئة</h2>
        <div v-for="([name, data]) in store.stats.categories" :key="name" class="category-stat">
          <div><span>{{ name }}</span><strong>{{ rate(data.earned / data.eligible) }}</strong></div>
          <progress :value="data.earned" :max="data.eligible" :aria-label="name" />
        </div>
      </section>
    </div>
    <div class="two-columns">
      <section class="card">
        <h2>أسابيع الرحلة</h2>
        <div v-for="(value, index) in weekly" :key="index" class="stat-row">
          <span>الأسبوع {{ arNumber(index + 1) }}</span>
          <progress v-if="value !== null" :value="value" max="1" :aria-label="'الأسبوع ' + arNumber(index + 1)" />
          <strong>{{ rate(value) }}</strong>
        </div>
        <h2>متوسط كل شهر</h2>
        <div v-for="month in months" :key="month.label" class="stat-row"><span>{{ month.label }}</span><strong>{{ rate(month.rate) }}</strong></div>
      </section>
      <section class="card">
        <h2>إجماليات الرحلة</h2>
        <div class="stat-row"><span class="section-icon"><BookOpen :size="20" /></span>
          <div>القرآن الكريم<p><strong>{{ arNumber(store.stats.totals.pages) }} صفحة · {{ arNumber(store.stats.totals.verses) }} آية</strong></p></div>
        </div>
        <div class="stat-row"><span class="section-icon gold"><Sparkles :size="20" /></span>
          <div>عدّادات الأذكار<p><strong>{{ arNumber(store.stats.totals.dhikr) }} مرة</strong></p></div>
        </div>
      </section>
    </div>
  </div>
  <section v-else class="card empty">
    <BarChart3 :size="30" /><h2>لا توجد أنشطة محتسبة بعد</h2><p>ستظهر إحصائياتك مع أول يوم فيه أنشطة تنطبق عليك.</p>
    <RouterLink to="/journey" class="text-link">عرض الرحلة</RouterLink>
  </section>
</template>
<style scoped>
.statistics { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--gap) }
.two-columns { align-items: stretch }
.stats-summary, .stat-row, .category-stat div { display: flex; align-items: center; gap: var(--md) }
.stats-summary { flex-wrap: wrap; justify-content: space-between; gap: var(--lg) }
.stat-grid { flex: 1 1 490px; display: grid; grid-template-columns: repeat(5,1fr); text-align: center }
.stat-grid > div { border-inline-start: 1px solid var(--border) }
.stat-grid strong { display: block; font-size: 1.45rem; color: var(--primary) }
.stat-grid span, .muted, .heading-group p, .method { font-size: var(--small); color: var(--muted) }
.method { margin-block: -10px }
.method summary { color: var(--primary); font-weight: 600; min-height: var(--target); padding-block: 10px }
.method p { margin-block-end: 8px; max-width: 84ch }
.stat-row { padding-block: 12px; border-block-end: 1px solid var(--border) }
.stat-row:last-child { border: 0 }
.stat-row > strong { margin-inline-start: auto; color: var(--primary) }
.stat-row progress { flex: 1 }
.stat-row + h2 { margin-block-start: 18px }
.category-stat { margin-block-start: 16px }
.category-stat div { justify-content: space-between; font-size: var(--small); margin-block-end: 5px }
.category-stat strong { color: var(--primary) }
@media (max-width: 550px) {
  .stat-grid { grid-template-columns: repeat(6,1fr); row-gap: 14px }
  .stat-grid > div { grid-column: span 2; border: 0 }
  .stat-grid > div:nth-child(n+4) { grid-column: span 3; border-block-start: 1px solid var(--border); padding-block-start: 8px }
  .stat-grid span { font-size: var(--caption) }
}
</style>
