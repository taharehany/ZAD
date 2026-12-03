<script setup lang="ts">
import { Chart, BarController, BarElement, CategoryScale, LineController, LineElement, LinearScale, PointElement, Tooltip } from 'chart.js'
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { arNumber } from '../../utils/dates'
import { theme } from '../../composables/theme'

Chart.register(BarController, BarElement, CategoryScale, LineController, LineElement, LinearScale, PointElement, Tooltip)
const props = defineProps<{ labels: string[]; values: number[]; title: string; type: 'line' | 'bar' }>()
const canvas = ref<HTMLCanvasElement>()
let chart: Chart | undefined
const media = matchMedia('(prefers-color-scheme: dark)')

function draw() {
  if (!canvas.value) return
  const tokens = getComputedStyle(document.documentElement)
  const primary = tokens.getPropertyValue('--primary').trim()
  const muted = tokens.getPropertyValue('--muted').trim()
  const border = tokens.getPropertyValue('--border').trim()
  chart?.destroy()
  chart = new Chart(canvas.value, {
    type: props.type,
    data: { labels: props.labels, datasets: [{
      label: props.title, data: props.values, backgroundColor: primary, borderColor: primary, borderRadius: 6,
      pointRadius: 3, tension: 0.32,
    }] },
    options: {
      responsive: true, maintainAspectRatio: false,
      animation: matchMedia('(prefers-reduced-motion: reduce)').matches ? false : { duration: 280 },
      plugins: { tooltip: { rtl: true, callbacks: { label: context => arNumber(context.parsed.y ?? 0) + '٪' } } },
      scales: {
        x: { reverse: true, grid: { display: false }, ticks: { color: muted, maxTicksLimit: 12 } },
        y: { min: 0, max: 100, position: 'right', ticks: { callback: value => arNumber(Number(value)) + '٪', color: muted, stepSize: 25 }, grid: { color: border } },
      },
    },
  })
}
const redraw = () => { void nextTick(draw) }
onMounted(() => { draw(); media.addEventListener('change', redraw) })
onBeforeUnmount(() => { chart?.destroy(); media.removeEventListener('change', redraw) })
watch(() => [props.labels, props.values, theme.value], redraw)
</script>

<template>
  <div class="chart-area"><canvas ref="canvas" role="img" :aria-label="title" /></div>
  <details class="chart-values">
    <summary>عرض قيم الرسم</summary>
    <ul><li v-for="(label, index) in labels" :key="index">{{ label }} · {{ arNumber(values[index]) }}٪</li></ul>
  </details>
</template>
