<script setup lang="ts">
import { useWorkspace } from '../../stores/workspace'
import { arDate } from '../../utils/dates'

const store = useWorkspace()
function discard(key: string) {
  if (window.confirm('هل تريد تجاهل تعديلك المحلي والرجوع إلى السجل المحفوظ؟')) store.discard(key)
}
</script>
<template>
  <div v-if="!store.online" class="notice">
    لا يوجد اتصال بالإنترنت. التعديلات مؤقتة في هذا التبويب. أبقه مفتوحًا واتصل قبل انتهاء اليوم ليتم الحفظ.
  </div>
  <section v-for="issue in store.unsaved" :key="issue.key" class="notice error sync-notice" role="alert">
    <strong>لم يُحفظ التغيير في {{ issue.title }} · {{ arDate(issue.date) }}</strong>
    <p>{{ issue.message }}</p>
    <details>
      <summary>مراجعة التغيير</summary>
      <p>تعديلك في هذا التبويب</p><pre dir="auto">{{ issue.local || 'فارغ' }}</pre>
      <template v-if="issue.remote !== undefined">
        <p>السجل المحفوظ</p><pre dir="auto">{{ issue.remote || 'فارغ' }}</pre>
      </template>
    </details>
    <div class="row-actions">
      <button v-if="['CONFLICT','NETWORK','BUSY','AUTH'].includes(issue.code)" :disabled="store.loading || !store.online" class="button small" @click="store.retry(issue.key)">
        {{ issue.code === 'CONFLICT' ? issue.remote === undefined ? 'جلب السجل المحفوظ' : 'استبدال المحفوظ بتعديلي' : 'إعادة المحاولة' }}
      </button>
      <button class="button small" :disabled="store.loading" @click="discard(issue.key)">تجاهل تعديلي</button>
    </div>
  </section>
</template>
<style scoped>
.sync-notice { display: grid; gap: 5px; grid-template-columns: minmax(0,1fr) }
summary { padding-block: 10px; min-height: var(--target); font-weight: 600 }
pre { font: inherit; white-space: pre-wrap; padding: 8px; background: var(--surface); border-radius: 8px }
</style>
