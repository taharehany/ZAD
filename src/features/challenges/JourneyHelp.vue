<script setup lang="ts">
import { CircleHelp } from 'lucide-vue-next'
</script>
<template>
  <details class="journey-help">
    <summary><CircleHelp :size="17" /> كيف أستخدم زَاد؟</summary>
    <p>تابع وردك الخاص كل يوم. اضغط على اسم النشاط لتسجيله أو اكتب العدد مباشرة. انتظر ظهور «تم الحفظ» قبل إغلاق الصفحة.</p>
    <p>يفتح كل يوم عند منتصف الليل بتوقيت الرحلة. بعد انتهائه يبقى سجلّك متاحًا للقراءة. لكل نشاط الوزن نفسه، ويُحتسب من الهدف ما أنجزته حتى ١٠٠٪. اختر «لا ينطبق» لاستبعاد نشاط من الحساب.</p>
    <p>يرى الرفقاء ملخص تقدّمك فقط إذا فعّلت المشاركة في <RouterLink class="text-link" to="/settings">الإعدادات</RouterLink>. لا تظهر لهم أنشطتك أو تأملاتك.</p>
  </details>
</template>
<style scoped>
.journey-help { color: var(--muted); font-size: var(--small); margin-block-start: var(--md); max-width: 72ch }
summary { display: flex; align-items: center; gap: 6px; min-height: var(--target); color: var(--primary); width: fit-content; font-weight: 600 }
summary::-webkit-details-marker { display: none }
summary::after { content: '+'; margin-inline-start: .25rem }
details[open] summary::after { content: '−' }
p { margin-block: 6px; animation: appear var(--duration) }
</style>
