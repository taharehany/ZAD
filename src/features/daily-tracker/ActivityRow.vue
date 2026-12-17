<script setup lang="ts">
import { computed } from 'vue'
import { Check, Minus, Plus } from 'lucide-vue-next'
import type { ActivityItem } from './groups'
import type { ProgressStatus } from '../../types/domain'
import { arNumber } from '../../utils/dates'

const props = defineProps<ActivityItem & { editable: boolean }>()
const emit = defineEmits<{ change: [value: number, status?: ProgressStatus]; editing: [active: boolean] }>()
const target = computed(() => props.entry?.targetSnapshot ?? props.activity.target)
const value = computed(() => props.entry?.value ?? 0)
const numeric = computed(() => props.activity.type !== 'boolean')
const limit = 1_000_000
function update(next: number) {
  const bounded = Math.min(limit, Math.max(0, Math.round(next)))
  if (Number.isFinite(bounded) && bounded !== value.value) emit('change', bounded)
}
function input(event: Event) {
  const field = event.target as HTMLInputElement
  if (field.validity.valid && field.value) update(field.valueAsNumber)
}
function normalize(event: Event) {
  const field = event.target as HTMLInputElement
  const next = field.valueAsNumber
  if (Number.isFinite(next)) update(next)
  field.value = String(Number.isFinite(next) ? Math.min(limit, Math.max(0, Math.round(next))) : value.value)
}
</script>

<template>
  <div class="activity-row" :class="{ 'activity-done': done, numeric: numeric && !skipped, skipped }">
    <button v-if="!numeric && editable && !skipped" type="button" class="activity-heading check-label" role="checkbox"
      :aria-checked="done" :aria-label="activity.title" @click="update(done ? 0 : 1)">
      <span class="activity-check"><Check v-if="done" :size="16" :stroke-width="3" /></span>
      <strong>{{ activity.title }}</strong>
    </button>
    <div v-else class="activity-heading">
      <span v-if="!numeric && !skipped" class="activity-check" aria-hidden="true"><Check v-if="done" :size="16" /></span>
      <div>
        <strong>{{ activity.title }}</strong>
        <small v-if="skipped">لا ينطبق</small>
        <small v-else-if="numeric">الهدف {{ arNumber(target) }} {{ activity.unit }} <Check v-if="done" :size="16" /></small>
        <span v-else class="sr-only">{{ done ? 'مكتمل' : 'غير مكتمل' }}</span>
      </div>
    </div>
    <div v-if="numeric && !skipped" class="numeric-activity">
      <template v-if="editable">
        <button v-if="value < target" class="quick-add" :aria-label="'إكمال هدف ' + activity.title" @click="update(target)">إكمال</button>
        <button v-if="target >= 20 && value + 10 <= target" class="quick-add" :aria-label="'زيادة عشر مرات، ' + activity.title"
          dir="ltr" @click="update(value + 10)">+١٠</button>
        <div class="stepper" dir="ltr">
          <button type="button" :aria-label="'إنقاص ' + activity.title" :disabled="value <= 0" @click="update(value - 1)"><Minus :size="17" /></button>
          <input type="number" inputmode="numeric" min="0" :max="limit" step="1" :value="value" :aria-label="activity.title"
            @focus="emit('editing', true)" @input="input" @blur="normalize($event); emit('editing', false)" @keydown.enter="($event.target as HTMLInputElement).blur()" />
          <button type="button" :aria-label="'زيادة ' + activity.title" :disabled="value >= limit" @click="update(value + 1)"><Plus :size="18" /></button>
        </div>
      </template>
      <strong v-else>{{ arNumber(value) }} {{ activity.unit }}</strong>
      <progress :value="Math.min(target, value)" :max="target" :aria-label="activity.title + '، التقدم'" />
    </div>
    <button v-if="editable" type="button" class="quiet-button" :aria-label="(skipped ? 'إعادة إدراج ' : 'لا ينطبق، ') + activity.title"
      @click="emit('change', 0, skipped ? 'recorded' : 'na')">{{ skipped ? 'إعادة الإدراج' : 'لا ينطبق' }}</button>
  </div>
</template>
