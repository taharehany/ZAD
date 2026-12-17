<script setup lang="ts">
import { computed } from 'vue'
import { Footprints } from 'lucide-vue-next'
import type { Participant } from '../../types/domain'
import { arNumber } from '../../utils/dates'
import { percentage } from '../../utils/progress'
import { initials } from '../../utils/people'

const props = defineProps<{ person: Participant; mine?: boolean; color?: number }>()
const label = (value: number) => value === -2 ? 'لا ينطبق' : value < 0 ? 'قادم' : value === 0 ? 'لا إنجاز مسجل أو لا ينطبق' : arNumber(percentage(value)) + '٪'
const hasDays = computed(() => props.person.heatmap.some(value => value >= 0))
</script>

<template>
  <article class="card person-card">
    <header class="person-name">
      <span class="avatar" :class="'avatar-tone-' + ((color ?? 0) % 4)" aria-hidden="true">{{ initials(person.displayName) }}</span>
      <h2><bdi>{{ person.displayName }}</bdi> <small v-if="mine"> (أنت)</small></h2>
      <strong v-if="hasDays">{{ label(person.completion) }}</strong>
    </header>
    <div v-if="hasDays" class="person-meta">
      <span>أيام مكتملة {{ arNumber(person.completedDays) }}</span><span><Footprints :size="16" /> التتابع {{ arNumber(person.streak) }}</span>
    </div>
    <p v-else class="muted">لا توجد أيام محتسبة بعد.</p>
    <div class="journey-strip" role="img" :aria-label="person.heatmap.map((value, index) => 'اليوم ' + arNumber(index + 1) + '، ' + label(value)).join(' · ')">
      <span v-for="(value, index) in person.heatmap" :key="index" :data-level="value < 0 ? value : value === 1 ? 2 : value > 0 ? 1 : 0"
        :title="'اليوم ' + arNumber(index + 1) + ' · ' + label(value)" />
    </div>
  </article>
</template>
<style scoped>
.person-name, .person-meta, .person-meta span { display: flex; align-items: center; gap: 10px }
.person-name h2 { font-size: 1.08rem }
.person-name small { color: var(--muted); font-size: var(--small) }
.person-name strong { margin-inline-start: auto; font-size: 1.25rem; color: var(--primary) }
.person-meta { justify-content: space-between; margin-block: 14px; font-size: var(--small); color: var(--muted); flex-wrap: wrap }
.person-meta span { gap: 5px }
.journey-strip { display: grid; grid-template-columns: repeat(30,minmax(0, 1fr)); gap: 3px; align-items: end }
.journey-strip span { height: 24px; background: var(--border); border-radius: 3px }
.journey-strip [data-level="2"] { background: var(--secondary) }
.journey-strip [data-level="1"] { background: var(--gold-text); height: 15px }
.journey-strip [data-level="0"] { height: 6px; background: var(--control) }
.journey-strip [data-level="-2"] { height: 3px }
.journey-strip [data-level="-1"] { background: var(--elevated) }
</style>
