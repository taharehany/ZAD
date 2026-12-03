<script setup lang="ts">
import { Flame } from 'lucide-vue-next'
import type { Participant } from '../../types/domain'
import { arNumber } from '../../utils/dates'
import { percentage } from '../../utils/progress'

defineProps<{ person: Participant; mine?: boolean; color?: number }>()
</script>

<template>
  <article class="card person-card">
    <div class="person-heading">
      <div class="person-name"><span class="avatar" :class="'avatar-tone-' + ((color ?? 0) % 4)">
        <img v-if="person.avatar" :src="person.avatar" alt="" referrerpolicy="no-referrer" /><template v-else>{{ person.displayName.split(/\s+/).slice(0, 2).map(part => part[0]).join('') }}</template>
      </span><div><strong>{{ person.displayName }}</strong><small v-if="mine">أنت</small></div></div>
      <strong class="person-percent">{{ arNumber(percentage(person.completion)) }}٪</strong>
    </div>
    <progress :value="person.completion" max="1" :aria-label="'نسبة إنجاز ' + person.displayName"></progress>
    <div class="person-meta"><span>{{ arNumber(person.completedDays) }} أيام مكتملة</span><span><Flame :size="15" /> {{ arNumber(person.streak) }} متتالية</span></div>
    <div class="heatmap compact" :aria-label="'ملخص الأيام لدى ' + person.displayName">
      <span v-for="(value, index) in person.heatmap" :key="index" :data-level="value < 0 ? 'locked' : Math.ceil(value * 4)" :title="'اليوم ' + arNumber(index + 1) + (value < 0 ? ' · مغلق' : ' · ' + arNumber(percentage(value)) + '٪')" />
    </div>
  </article>
</template>
