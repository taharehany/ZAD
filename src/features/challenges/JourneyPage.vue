<script setup lang="ts">
import { CalendarDays, Flag } from 'lucide-vue-next'
import { useWorkspace } from '../../stores/workspace'
import { arDate, arNumber } from '../../utils/dates'
import CalendarCard from './CalendarCard.vue'

const store = useWorkspace()
</script>

<template>
  <div class="page-intro"><span class="eyebrow"><Flag :size="16" /> تحدياتي</span><h1>رحلة الالتزام</h1><p>استعرض أيام التحدي الحالي ورحلاتك السابقة.</p></div>
  <section v-if="store.challenge" class="card journey-selector">
    <div><h2>{{ store.challenge.name }}</h2><p class="muted">{{ arDate(store.challenge.startDate) }} · {{ arNumber(store.challenge.duration) }} يومًا</p></div>
    <label>اختر رحلة<select :value="store.challenge.id" :disabled="store.loading" @change="store.load(($event.target as HTMLSelectElement).value)"><option v-for="challenge in store.workspace?.challenges" :key="challenge.id" :value="challenge.id">{{ challenge.name }}</option></select></label>
  </section>
  <CalendarCard v-if="store.challenge" />
  <section v-else class="card empty"><CalendarDays :size="30" /><h2>لا توجد رحلة متاحة</h2><p>ستظهر التحديات التي تنضم إليها هنا.</p></section>
</template>
