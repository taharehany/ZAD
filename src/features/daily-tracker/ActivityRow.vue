<script setup lang="ts">
import { computed } from 'vue'
import { Check, Minus, Plus } from 'lucide-vue-next'
import type { Activity, Progress } from '../../types/domain'
import { arNumber } from '../../utils/dates'

const props = defineProps<{ activity: Activity; entry?: Progress; editable: boolean }>()
const emit = defineEmits<{ change: [value: number, status?: Progress['status']] }>()
const target = computed(() => props.entry?.targetSnapshot ?? props.activity.target)
const value = computed(() => props.entry?.value ?? 0)
const skipped = computed(() => props.entry?.status === 'na')
const done = computed(() => !skipped.value && value.value >= target.value)
const update = (next: number) => emit('change', Math.min(1000000, Math.max(0, Math.round(next || 0))))
</script>

<template>
  <div class="activity-row" :class="{ 'activity-done': done }">
    <div class="activity-heading">
      <button v-if="activity.type === 'boolean' && editable" type="button" class="activity-check" role="checkbox" :aria-checked="done" :aria-label="activity.title" :disabled="skipped" @click="update(done ? 0 : 1)"><Check v-if="done" :size="16" /></button>
      <span v-else-if="activity.type === 'boolean'" class="activity-check readonly-check" :aria-label="done ? 'مكتمل' : 'غير مكتمل'"><Check v-if="done" :size="16" /></span>
      <div><strong>{{ activity.title }}</strong><small v-if="skipped">لا ينطبق</small><small v-else-if="activity.type !== 'boolean'">الهدف {{ arNumber(target) }} {{ activity.unit }}</small></div>
    </div>
    <div class="activity-actions">
      <div v-if="activity.type !== 'boolean' && !skipped" class="numeric-activity">
        <div v-if="editable" class="stepper" dir="ltr">
          <button type="button" :aria-label="'إنقاص ' + activity.title" :disabled="value <= 0" @click="update(value - 1)"><Minus :size="15" /></button>
          <input type="number" inputmode="numeric" min="0" max="1000000" step="1" :value="value" :aria-label="activity.title" @change="update(($event.target as HTMLInputElement).valueAsNumber)" />
          <button type="button" :aria-label="'زيادة ' + activity.title" @click="update(value + 1)"><Plus :size="15" /></button>
        </div>
        <span v-else>{{ arNumber(value) }} {{ activity.unit }}</span>
        <progress :value="Math.min(target, value)" :max="target" :aria-label="activity.title + '، التقدم'"></progress>
      </div>
      <button v-if="editable" type="button" class="quiet-button" :aria-label="(skipped ? 'إعادة إدراج ' : 'لا ينطبق، ') + activity.title" @click="emit('change', 0, skipped ? 'recorded' : 'na')">{{ skipped ? 'إعادة الإدراج' : 'لا ينطبق' }}</button>
    </div>
  </div>
</template>
