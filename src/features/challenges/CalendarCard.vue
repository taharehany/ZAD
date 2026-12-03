<script setup lang="ts">
import { ref } from 'vue'
import { CalendarDays, Check, Circle, Clock3, LockKeyhole, Minus, X } from 'lucide-vue-next'
import { useRouter } from 'vue-router'
import { useWorkspace } from '../../stores/workspace'
import { arDate, arNumber } from '../../utils/dates'
import type { DayState } from '../../types/domain'

withDefaults(defineProps<{ heading?: string }>(), { heading: 'تقويم الرحلة' })
const store = useWorkspace()
const router = useRouter()
const locked = ref('')
const states = {
  complete: { label: 'مكتمل', icon: Check },
  partial: { label: 'مكتمل جزئيًا', icon: Clock3 },
  missed: { label: 'يوم فائت', icon: X },
  current: { label: 'اليوم', icon: Circle },
  locked: { label: 'مغلق', icon: LockKeyhole },
  excused: { label: 'بلا أنشطة مؤهلة', icon: Minus },
}
function open(date: string, state: DayState) {
  locked.value = ''
  if (state === 'locked') { locked.value = 'يفتح هذا اليوم في ' + arDate(date) + '.'; return }
  void router.push({ name: 'day', params: { date } })
}
</script>

<template>
  <section class="card calendar-card" aria-labelledby="calendar-heading">
    <header class="section-header">
      <div class="heading-group"><span class="section-icon"><CalendarDays :size="20" /></span><div><h2 id="calendar-heading">{{ heading }}</h2><p>تابع خطواتك يومًا بعد يوم.</p></div></div>
      <span v-if="store.challenge" class="calendar-range">{{ arDate(store.challenge.startDate, { day: 'numeric', month: 'short' }) }} <span>—</span> {{ store.days.at(-1) ? arDate(store.days.at(-1)!.date, { day: 'numeric', month: 'short' }) : '' }}</span>
    </header>
    <div class="calendar-grid">
      <button v-for="(day, index) in store.stats.summaries" :key="day.date" type="button" class="day-cell" :class="[day.state, { today: day.date === store.today }]" :aria-current="day.date === store.today ? 'date' : undefined"
        :aria-label="'اليوم ' + arNumber(index + 1) + '، ' + arDate(day.date) + '، ' + states[day.state].label"
        :title="arDate(day.date) + ' • ' + states[day.state].label" @click="open(day.date, day.state)">
        <strong>{{ arNumber(index + 1) }}</strong><component :is="states[day.state].icon" :size="13" :stroke-width="2" />
      </button>
    </div>
    <p v-if="locked" class="notice locked-message" role="status"><LockKeyhole :size="15" /> {{ locked }}</p>
    <div class="calendar-legend">
      <span v-for="(state, stateKey) in states" :key="stateKey"><i :class="stateKey"><component :is="state.icon" :size="11" /></i>{{ state.label }}</span>
    </div>
  </section>
</template>
