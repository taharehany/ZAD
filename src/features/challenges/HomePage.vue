<script setup lang="ts">
import { computed } from 'vue'
import { ArrowLeft, BookOpen, CalendarDays, CheckCircle2, ChevronLeft, Clock3, Footprints, Leaf, UsersRound } from 'lucide-vue-next'
import { useWorkspace } from '../../stores/workspace'
import { arDate, arNumber, dayDifference } from '../../utils/dates'
import { percentage } from '../../utils/progress'
import { initials } from '../../utils/people'
import { groupActivities } from '../daily-tracker/groups'
import CalendarCard from './CalendarCard.vue'
import JourneyHelp from './JourneyHelp.vue'

const store = useWorkspace()
const firstName = computed(() => store.user?.displayName.trim().split(/\s+/)[0])
const currentNumber = computed(() => store.challenge ? dayDifference(store.challenge.startDate, store.today) + 1 : 0)
const today = computed(() => store.stats.summaries.find(day => day.date === store.today))
const remaining = computed(() => groupActivities(store.currentDay).filter(group => group.remaining.length))
const people = computed(() => store.workspace?.participants.filter(person => person.id !== store.user?.id) ?? [])
const minutesLeft = computed(() => Math.ceil(store.millisecondsLeft / 60_000))
const timeLeft = computed(() => [Math.floor(minutesLeft.value / 60), minutesLeft.value % 60]
  .map(number => number.toLocaleString('ar-EG', { minimumIntegerDigits: 2 })).join(':'))
const canTrack = computed(() => !!today.value && minutesLeft.value > 0)
</script>

<template>
  <div class="page-intro home-intro">
    <h1>السلام عليكم، <bdi>{{ firstName }}</bdi></h1>
    <p v-if="store.today"><CalendarDays :size="17" /> {{ arDate(store.today) }}</p>
  </div>
  <template v-if="store.challenge">
    <section class="challenge-hero" aria-labelledby="hero-heading">
      <div class="hero-content">
        <div class="hero-kicker">
          <strong v-if="today">اليوم {{ arNumber(currentNumber) }} من {{ arNumber(store.challenge.duration) }}</strong>
          <strong v-else>{{ store.challenge.status === 'upcoming' ? 'رحلة قادمة' : 'رحلة منتهية' }}</strong>
          <span>{{ store.challenge.name }}</span>
        </div>
        <template v-if="today && canTrack">
          <h2 id="hero-heading">ورد اليوم</h2>
          <div v-if="today.eligible" class="hero-progress">
            <span>أتممت {{ arNumber(today.completed) }} من {{ arNumber(today.eligible) }} نشاطًا</span>
            <strong>{{ arNumber(percentage(today.completion)) }}٪</strong>
            <progress max="1" :value="today.completion" aria-label="إنجاز ورد اليوم" />
          </div>
          <p v-else>لا توجد أنشطة تنطبق عليك اليوم.</p>
          <div class="hero-actions">
            <RouterLink class="button hero-button" :to="{ name: 'day', query: today.completion && remaining.length ? { view: 'remaining' } : {} }">
              <BookOpen :size="19" />{{ !remaining.length ? 'مراجعة الورد' : today.completion ? 'أكمل ورد اليوم' : 'ابدأ ورد اليوم' }}<ArrowLeft :size="18" />
            </RouterLink>
            <span class="time-left"><Clock3 :size="16" /> متبقٍّ <bdi dir="ltr">{{ timeLeft }}</bdi> ساعة</span>
          </div>
        </template>
        <template v-else>
          <h2 id="hero-heading">{{ today ? 'انتهى اليوم' : store.challenge.status === 'upcoming' ? 'اقتربت البداية' : 'اكتملت مدة الرحلة' }}</h2>
          <p>{{ today ? 'اتصل بالإنترنت لتحديث التاريخ.' : store.challenge.status === 'upcoming' ? 'تبدأ الرحلة في ' + arDate(store.challenge.startDate) : 'يمكنك مراجعة أيامك وتأملاتك في أي وقت.' }}</p>
          <RouterLink class="button hero-button" :to="{ name: 'journey' }">عرض الرحلة <ArrowLeft :size="18" /></RouterLink>
        </template>
      </div>
    </section>
    <div class="home-grid">
      <section v-if="canTrack" class="card remaining">
        <header class="section-header">
          <h2>المتبقي اليوم</h2>
          <RouterLink class="text-link" :to="{ name: 'day' }">كل الأنشطة <ArrowLeft :size="16" /></RouterLink>
        </header>
        <RouterLink v-for="group in remaining.slice(0, 3)" :key="group.name" class="remaining-row"
          :to="{ name: 'day', query: { view: 'remaining', group: group.index } }">
          <span class="section-icon" :class="group.tone"><component :is="group.icon" :size="21" /></span>
          <span><strong>{{ group.name }}</strong><small>{{ group.remaining[0].activity.title }}</small></span>
          <span class="remaining-count">{{ arNumber(group.remaining.length) }}</span>
          <ChevronLeft :size="18" />
        </RouterLink>
        <RouterLink v-if="remaining.length > 3" class="text-link" :to="{ name: 'day', query: { view: 'remaining' } }">عرض كل ما تبقّى</RouterLink>
        <div v-if="!remaining.length" class="empty">
          <CheckCircle2 :size="34" />
          <strong>{{ today?.eligible ? 'اكتمل ورد اليوم' : 'لا توجد أنشطة متبقية' }}</strong>
          <RouterLink class="text-link" :to="{ name: 'day', query: { view: 'reflection' } }">دوّن تأمّل اليوم <ArrowLeft :size="16" /></RouterLink>
        </div>
      </section>
      <CalendarCard :preview="canTrack" />
    </div>
    <div class="home-insights">
      <RouterLink v-if="store.stats.eligibleDays.length" class="card insight" :to="{ name: 'statistics' }">
        <span class="section-icon"><Footprints :size="21" /></span>
        <div><h2>مداومتك</h2><small>أيام مكتملة {{ arNumber(store.stats.completed) }} <span>·</span> التتابع الحالي {{ arNumber(store.stats.streak) }}</small></div>
        <ChevronLeft :size="18" />
      </RouterLink>
      <RouterLink class="card insight" :to="{ name: 'companions' }">
        <span class="section-icon blue"><UsersRound :size="21" /></span>
        <div><h2>رفقاء الرحلة</h2><small>{{ people.length ? 'اطّلع على التقدّم المشترك' : 'لا توجد ملخصات مشتركة بعد' }}</small></div>
        <span class="avatar-stack"><span v-for="(person, index) in people.slice(0, 3)" :key="person.id" class="avatar" :class="'avatar-tone-' + index">{{ initials(person.displayName) }}</span></span>
        <ChevronLeft :size="18" />
      </RouterLink>
    </div>
  </template>
  <section v-else class="card empty">
    <Leaf :size="30" /><h2>أهلًا بك في زَاد</h2><p>يمكن لمشرف المجموعة إضافتك إلى رحلة. ستجد هنا وردك عند انضمامك.</p>
    <RouterLink v-if="store.user?.role === 'admin'" class="button primary" :to="{ name: 'admin' }">أنشئ تحديًا</RouterLink>
  </section>
  <JourneyHelp />
</template>

<style src="./home.css"></style>
