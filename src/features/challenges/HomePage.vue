<script setup lang="ts">
import { computed } from 'vue'
import { BookOpen, CalendarDays, Clock3, LockKeyhole, Sparkles, UsersRound } from 'lucide-vue-next'
import { useWorkspace } from '../../stores/workspace'
import { arDate, arNumber, dayDifference } from '../../utils/dates'
import { percentage } from '../../utils/progress'
import ProgressRing from '../../components/ui/ProgressRing.vue'
import CalendarCard from './CalendarCard.vue'
import ParticipantCard from '../participants/ParticipantCard.vue'

const store = useWorkspace()
const firstName = computed(() => store.user?.displayName.split(/\s+/)[0])
const currentNumber = computed(() => store.challenge ? Math.min(store.challenge.duration, Math.max(0, dayDifference(store.challenge.startDate, store.today) + 1)) : 0)
const remaining = computed(() => Math.max(0, (store.challenge?.duration ?? 0) - store.stats.elapsed.length))
const todaySummary = computed(() => store.stats.summaries.find(day => day.date === store.today))
const countdown = computed(() => {
  const seconds = Math.floor(store.millisecondsLeft / 1000)
  const format = new Intl.NumberFormat('ar-EG', { minimumIntegerDigits: 2 })
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60].map(number => format.format(number)).join(':')
})
</script>

<template>
  <div class="page-intro home-intro">
    <div class="eyebrow"><Sparkles :size="15" /> بسم الله نبدأ</div>
    <h1>السلام عليكم، {{ firstName }} <span class="greeting-mark">✦</span></h1>
    <p>خطوة صغيرة اليوم، وأثر طيّب يمتدّ.</p>
  </div>

  <template v-if="store.challenge">
    <div class="home-overview">
      <section class="challenge-hero" aria-labelledby="hero-heading">
        <div class="hero-art" aria-hidden="true">
          <div class="hero-arch arch-outer"></div><div class="hero-arch arch-middle"></div><div class="hero-arch arch-inner"></div>
          <div class="hero-rosette"><i></i><i></i><i></i><i></i><span>✧</span></div>
          <span class="hero-star hero-star-a">✧</span><span class="hero-star hero-star-b">✦</span><span class="hero-star hero-star-c">✧</span>
        </div>
        <div class="hero-content">
          <span class="hero-tag"><CalendarDays :size="14" /> {{ store.challenge.status === 'active' ? 'تحدٍّ جارٍ' : store.challenge.status === 'upcoming' ? 'تحدٍّ قادم' : 'تحدٍّ منتهٍ' }}</span>
          <h2 id="hero-heading">{{ store.challenge.name }}</h2>
          <p>{{ store.challenge.description }}</p>
          <div class="hero-metrics">
            <div><strong>{{ arNumber(currentNumber) }} <small>/ {{ arNumber(store.challenge.duration) }}</small></strong><span>يوم الرحلة</span></div>
            <div><strong>{{ arNumber(store.stats.completed) }}</strong><span>أيام مكتملة</span></div>
            <div><strong>{{ arNumber(remaining) }}</strong><span>يومًا متبقيًا</span></div>
          </div>
          <div class="hero-progress"><span>تقدّم الرحلة</span><strong>{{ arNumber(percentage(store.stats.fullRate)) }}٪</strong></div>
          <progress :value="store.stats.fullRate" max="1" aria-label="تقدّم الرحلة"></progress>
          <RouterLink class="button hero-button" :to="{ name: store.currentDay ? 'day' : 'journey' }"><BookOpen :size="17" />{{ store.currentDay ? 'ابدأ ورد اليوم' : 'عرض رحلة الالتزام' }}</RouterLink>
        </div>
      </section>

      <section class="card today-card" aria-labelledby="today-heading">
        <header class="section-header"><div class="heading-group"><span class="section-icon gold"><BookOpen :size="19" /></span><div><h2 id="today-heading">ورد اليوم</h2><p v-if="store.today">{{ arDate(store.today, { weekday: 'long', day: 'numeric', month: 'long' }) }}</p></div></div></header>
        <template v-if="todaySummary">
          <ProgressRing :value="todaySummary.completion" :size="120" />
          <p class="today-count"><strong>{{ arNumber(todaySummary.completed) }}</strong> من {{ arNumber(todaySummary.eligible) }} نشاطًا مكتملًا</p>
          <div class="countdown"><Clock3 :size="17" /><span>إغلاق اليوم خلال</span><strong dir="ltr">{{ countdown }}</strong></div>
        </template>
        <div v-else class="today-empty"><LockKeyhole :size="28" /><p>لا يوجد ورد متاح اليوم.</p></div>
      </section>
    </div>

    <CalendarCard />
    <section class="companions-section" aria-labelledby="companions-heading">
      <header class="section-header"><div class="heading-group"><span class="section-icon"><UsersRound :size="20" /></span><div><h2 id="companions-heading">رفقاء الرحلة</h2><p>ملخصات التقدّم التي اختار رفقاؤك مشاركتها.</p></div></div>
        <RouterLink class="text-link" :to="{ name: 'companions' }">عرض الرفقاء</RouterLink>
      </header>
      <div v-if="store.workspace?.participants.length" class="people-grid">
        <ParticipantCard v-for="(person, index) in store.workspace.participants.slice(0, 3)" :key="person.id" :person="person" :mine="person.id === store.user?.id" :color="index" />
      </div>
      <div v-else class="card empty compact-empty">لا توجد ملخصات مشتركة في هذه الرحلة بعد.</div>
    </section>
  </template>
  <section v-else class="card empty"><CalendarDays :size="30" /><h2>رحلتك تبدأ قريبًا</h2><p>ستظهر تحدياتك هنا عند إضافتك إلى رحلة.</p><RouterLink v-if="store.user?.role === 'admin'" class="button primary" :to="{ name: 'admin' }">أنشئ تحديًا</RouterLink></section>
</template>
