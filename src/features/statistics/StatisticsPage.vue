<script setup lang="ts">
import { computed } from 'vue'
import { Activity, BarChart3, BookOpen, CheckCircle2, Flame, Heart } from 'lucide-vue-next'
import CompletionChart from '../../components/charts/CompletionChart.vue'
import { useWorkspace } from '../../stores/workspace'
import { arDate, arNumber } from '../../utils/dates'
import { percentage } from '../../utils/progress'

const store = useWorkspace()
const cards = computed(() => [
  { title: 'أيام مكتملة', value: store.stats.completed, icon: CheckCircle2 },
  { title: 'أيام مكتملة جزئيًا', value: store.stats.partial, icon: Activity },
  { title: 'أيام فائتة', value: store.stats.missed, icon: BarChart3 },
  { title: 'التتابع الحالي', value: store.stats.streak, icon: Flame },
  { title: 'أطول تتابع', value: store.stats.longest, icon: Flame },
])
const weekly = computed(() => {
  const elapsed = store.stats.elapsed
  return Array.from({ length: Math.ceil(elapsed.length / 7) }, (_, index) => {
    const days = elapsed.slice(index * 7, index * 7 + 7).filter(day => day.eligible > 0)
    return percentage(days.reduce((total, day) => total + day.completion, 0) / (days.length || 1))
  })
})
const months = computed(() => {
  const map = new Map<string, typeof store.stats.summaries>()
  for (const day of store.stats.summaries) {
    const key = day.date.slice(0, 7)
    if (!map.has(key)) map.set(key, [])
    map.get(key)?.push(day)
  }
  return [...map]
})
</script>

<template>
  <div class="page-intro"><span class="eyebrow"><BarChart3 :size="16" /> متابعة شخصية</span><h1>إحصائياتي</h1><p>تصف النسب تنفيذ الأنشطة التي اخترت متابعتها.</p></div>
  <template v-if="store.challenge && store.stats.elapsed.length">
    <div class="stat-grid">
      <article v-for="card in cards" :key="card.title" class="card stat-item"><span class="section-icon"><component :is="card.icon" :size="19" /></span><strong>{{ arNumber(card.value) }}</strong><span>{{ card.title }}</span></article>
    </div>
    <section class="card rate-card">
      <div><strong>{{ arNumber(percentage(store.stats.elapsedRate)) }}٪</strong><span>متوسط تقدّم الأيام حتى اليوم</span></div><div><strong>{{ arNumber(percentage(store.stats.fullRate)) }}٪</strong><span>التقدّم عبر مدة الرحلة كاملة</span></div>
    </section>
    <div class="two-columns">
      <section class="card chart-card"><h2>الاتّساق اليومي</h2><CompletionChart type="line" title="نسبة الإنجاز اليومي" :labels="store.stats.elapsed.map(day => arDate(day.date, { day: 'numeric', month: 'short' }))" :values="store.stats.elapsed.map(day => percentage(day.completion))" /></section>
      <section class="card chart-card"><h2>التقدّم الأسبوعي</h2><CompletionChart type="bar" title="متوسط الإنجاز الأسبوعي" :labels="weekly.map((_, i) => 'الأسبوع ' + arNumber(i + 1))" :values="weekly" /></section>
    </div>
    <div class="two-columns">
      <section class="card chart-card">
        <h2>خريطة النشاط الشهرية</h2>
        <div v-for="([month, days]) in months" :key="month" class="month-row"><p>{{ arDate(month + '-01', { month: 'long', year: 'numeric' }) }}</p><div class="heatmap">
          <span v-for="day in days" :key="day.date" :data-level="day.state === 'locked' ? 'locked' : Math.ceil(day.completion * 4)" :title="arDate(day.date) + ' · ' + (day.state === 'locked' ? 'مغلق' : arNumber(percentage(day.completion)) + '٪')">{{ arNumber(Number(day.date.slice(-2))) }}</span>
        </div></div>
      </section>
      <section class="card chart-card"><h2>الإنجاز حسب الفئة</h2><div v-for="([name, data]) in store.stats.categories" :key="name" class="category-stat"><div><span>{{ name }}</span><strong>{{ arNumber(percentage(data.earned / data.eligible)) }}٪</strong></div><progress :value="data.earned" :max="data.eligible" :aria-label="name"></progress></div></section>
    </div>
    <div class="two-columns">
      <section class="card totals"><BookOpen :size="21" /><div><h2>القرآن الكريم</h2><p>{{ arNumber(store.stats.totals.pages) }} صفحة · {{ arNumber(store.stats.totals.verses) }} آية</p></div></section>
      <section class="card totals"><Heart :size="21" /><div><h2>الأذكار المسجّلة</h2><p>{{ arNumber(store.stats.totals.dhikr) }} مرة</p></div></section>
    </div>
  </template>
  <section v-else class="card empty"><BarChart3 :size="30" /><h2>تبدأ الإحصائيات مع أول يوم</h2><p>ستجد هنا ملخصًا لتقدّمك خلال الرحلة.</p></section>
</template>
