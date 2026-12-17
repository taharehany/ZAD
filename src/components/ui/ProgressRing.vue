<script setup lang="ts">
import { computed } from 'vue'
import { arNumber } from '../../utils/dates'
import { percentage } from '../../utils/progress'

const props = withDefaults(defineProps<{ value: number; size?: number; label?: string }>(), { size: 112, label: 'إنجاز اليوم' })
const percent = computed(() => percentage(props.value))
</script>

<template>
  <div class="progress-ring" :style="{ width: size + 'px', height: size + 'px' }" role="img" :aria-label="label + ' ' + arNumber(percent) + '٪'">
    <svg viewBox="0 0 112 112" aria-hidden="true">
      <circle cx="56" cy="56" r="48" />
      <circle class="ring-value" cx="56" cy="56" r="48" pathLength="100" :stroke-dasharray="percent + ' 100'" />
    </svg>
    <strong>{{ arNumber(percent) }}٪</strong>
  </div>
</template>
<style scoped>
.progress-ring { display: grid; place-items: center; color: var(--primary); flex: none }
svg, strong { grid-area: 1/1 }
svg { width: 100%; height: 100%; transform: rotate(-90deg); fill: none; stroke: var(--elevated); stroke-width: 9 }
.ring-value { stroke: var(--primary); stroke-linecap: round; transition: stroke-dasharray var(--duration) var(--ease) }
</style>
