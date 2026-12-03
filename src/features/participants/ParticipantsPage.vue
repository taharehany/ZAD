<script setup lang="ts">
import { HeartHandshake, UsersRound } from 'lucide-vue-next'
import { useWorkspace } from '../../stores/workspace'
import ParticipantCard from './ParticipantCard.vue'

const store = useWorkspace()
</script>

<template>
  <div class="page-intro"><span class="eyebrow"><UsersRound :size="16" /> نعين بعضنا</span><h1>رفقاء الرحلة</h1><p>تقدّمٌ نشاركه لنتشجّع على المداومة.</p></div>
  <div class="notice privacy-note"><HeartHandshake :size="20" /> تظهر هنا ملخصات التقدّم لمن اختاروا مشاركتها. تبقى تفاصيل الأنشطة والتأملات خاصة، والنسب لمتابعة المداومة.</div>
  <div v-if="store.workspace?.participants.length" class="people-grid">
    <ParticipantCard v-for="(person, index) in store.workspace.participants" :key="person.id" :person="person" :mine="person.id === store.user?.id" :color="index" />
  </div>
  <section v-else class="card empty"><UsersRound :size="30" /><h2>لا توجد ملخصات مشتركة بعد</h2><p>ستظهر ملخصات الرفقاء هنا عندما يختارون مشاركتها.</p></section>
</template>
