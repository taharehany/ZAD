<script setup lang="ts">
import { arNumber } from '../../utils/dates'

defineProps<{ labels: string[]; values: (number | null)[]; title: string }>()
const format = (value: number | null) => value == null ? 'لا ينطبق' : arNumber(value) + '٪'
</script>

<template>
  <figure class="chart" :aria-label="title">
    <div class="chart-bars" aria-hidden="true">
      <div v-for="(value, index) in values" :key="index" class="bar-column" :title="labels[index] + ' · ' + format(value)">
        <strong>{{ value === null ? '–' : format(value) }}</strong>
        <span class="bar-track"><span v-if="value" class="bar-fill" :style="{ height: value + '%' }" /></span>
        <span>{{ labels[index] }}</span>
      </div>
    </div>
    <ol class="sr-only">
      <li v-for="(value, index) in values" :key="index">{{ labels[index] }} · {{ format(value) }}</li>
    </ol>
  </figure>
</template>
<style scoped>
.chart-bars { display: flex; gap: 5px; margin-block: var(--md); color: var(--muted); font-size: var(--caption) }
.bar-column { flex: 1; display: grid; grid-template-rows: auto 118px 1fr; justify-items: center; text-align: center; gap: 6px; min-width: 0 }
.bar-column strong { color: var(--text); font-size: var(--small) }
.bar-track { width: min(78%, 36px); display: flex; align-items: end; border-radius: 7px; background: var(--elevated); overflow: hidden }
.bar-fill { width: 100%; border-radius: inherit; background: var(--secondary); transition: height var(--duration) var(--ease) }
</style>
