<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ArrowLeft, Check, CircleDashed, CircleDot, CircleMinus, LockKeyhole, PieChart } from 'lucide-vue-next'
import { useRouter } from 'vue-router'
import { useWorkspace } from '../../stores/workspace'
import { arDate, arNumber } from '../../utils/dates'
import type { DaySummary } from '../../types/domain'

defineProps<{ preview?: boolean }>()
const store = useWorkspace()
const router = useRouter()
const locked = ref('')
const states = {
  current: { label: 'اليوم', icon: CircleDot },
  complete: { label: 'مكتمل', icon: Check },
  partial: { label: 'جزئي', icon: PieChart },
  missed: { label: 'فائت', icon: CircleDashed },
  locked: { label: 'مغلق', icon: LockKeyhole },
  excused: { label: 'لا ينطبق', icon: CircleMinus },
}
const legend = computed(() => Object.entries(states).filter(([key]) =>
  store.stats.summaries.some(day => day.state === key || (key === 'current' && day.date === store.today))))
watch(() => [store.challenge?.id, store.today], () => { locked.value = '' })
function open({ date, state }: DaySummary) {
  locked.value = ''
  if (state === 'locked') {
    locked.value = 'يفتح هذا اليوم في ' + arDate(date) + ' بتوقيت الرحلة.'
    return
  }
  void router.push({ name: 'day', params: { date } })
}
</script>

<template>
  <section class="card calendar-card" aria-labelledby="calendar-heading">
    <header class="section-header">
      <h2 id="calendar-heading">تقويم الرحلة</h2>
      <RouterLink v-if="preview" class="text-link" :to="{ name: 'journey' }">عرض الرحلة <ArrowLeft :size="16" /></RouterLink>
      <small v-else-if="store.challenge && store.days.length" class="muted">
        {{ arDate(store.challenge.startDate, { day: 'numeric', month: 'short' }) }} – {{ arDate(store.days[store.days.length - 1].date, { day: 'numeric', month: 'short' }) }}
      </small>
    </header>
    <div class="calendar-grid">
      <button v-for="(day, index) in store.stats.summaries" :key="day.date" type="button" class="day-cell"
        :class="[day.state, { today: day.date === store.today }]" :aria-current="day.date === store.today ? 'date' : undefined"
        :aria-label="'اليوم ' + arNumber(index + 1) + '، ' + arDate(day.date) + '، ' + states[day.state].label"
        :title="arDate(day.date) + ' · ' + states[day.state].label" @click="open(day)">
        <strong>{{ arNumber(index + 1) }}</strong><component :is="states[day.state].icon" :size="13" :stroke-width="day.state === 'complete' ? 3 : 1.9" aria-hidden="true" />
      </button>
    </div>
    <p v-if="locked" class="notice locked-message" role="status"><LockKeyhole :size="16" /> {{ locked }}</p>
    <div class="calendar-legend">
      <span v-for="[key, state] in legend" :key="key"><i :class="key"><component :is="state.icon" :size="13" :stroke-width="2.2" /></i>{{ state.label }}</span>
    </div>
  </section>
</template>
<style scoped>
.calendar-card { display: flex; flex-direction: column; container-type: inline-size }
.calendar-grid { display: grid; grid-template-columns: repeat(10,minmax(0,1fr)); gap: 8px; flex: 1 }
.day-cell, .calendar-legend i { display: grid; place-content: center; justify-items: center; border-radius: var(--radius-sm) }
.day-cell { gap: 4px; min-block-size: 48px; font-size: 1rem; line-height: 1.2; padding: 5px 0 }
.day-cell:hover { box-shadow: inset 0 0 0 1.5px currentColor }
.day-cell.locked { font-weight: 400; background: var(--bg); color: var(--muted) }
.locked strong { font-weight: 400 }
.locked svg { opacity: .84 }
.locked, .excused { background: var(--elevated); color: var(--muted) }
.complete { background: var(--soft-green); color: var(--primary) }
.partial { background: var(--soft-gold); color: var(--gold-text) }
.missed { background: var(--soft-red); color: var(--red-text) }
.current, .day-cell.today { background: var(--primary); color: var(--on-primary) }
.day-cell.today { box-shadow: 0 0 0 2px var(--surface), 0 0 0 3px var(--primary) }
.calendar-legend { display: flex; align-items: center; gap: 8px 16px; flex-wrap: wrap; margin-block-start: 18px; color: var(--muted); font-size: var(--caption) }
.calendar-legend span { display: flex; align-items: center; gap: 5px }
.calendar-legend i { width: 20px; height: 20px; border-radius: 6px }
.locked-message { margin: var(--md) 0 0 }
@container (max-width: 492px) {
  .calendar-grid { grid-template-columns: repeat(6,minmax(0,1fr)); gap: 7px }
  .calendar-legend { gap: 7px 12px }
}
@container (max-width: 298px) {
  .calendar-grid { grid-template-columns: repeat(5,minmax(0,1fr)) }
}
</style>
