<script setup lang="ts">
import { computed } from 'vue'
import { arNumber } from '../../utils/dates'

const props = withDefaults(defineProps<{ value: number; size?: number; label?: string }>(), { size: 112, label: 'إنجاز اليوم' })
const percent = computed(() => Math.round(props.value * 100))
</script>

<template>
  <div class="progress-ring" :style="{ width: size + 'px', height: size + 'px' }" role="img" :aria-label="label + ' ' + arNumber(percent) + '٪'">
    <svg viewBox="0 0 112 112" aria-hidden="true">
      <circle class="ring-track" cx="56" cy="56" r="48" />
      <circle class="ring-value" cx="56" cy="56" r="48" pathLength="100" :stroke-dasharray="percent + ' 100'" />
    </svg>
    <div class="ring-text"><strong>{{ arNumber(percent) }}<small>٪</small></strong><span>{{ label }}</span></div>
  </div>
</template>
