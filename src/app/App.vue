<script setup lang="ts">
import { onErrorCaptured, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useWorkspace } from '../stores/workspace'
import { adapter, finishGoogleLogin, hasSession } from '../services/api'
import { relayCallback } from '../services/api/reauth'
import AppShell from '../components/layout/AppShell.vue'
import BrandMark from '../components/ui/BrandMark.vue'
import LoadingState from '../components/ui/LoadingState.vue'
import SyncNotice from '../components/ui/SyncNotice.vue'
import LoginPage from '../features/auth/LoginPage.vue'
import { registerUpdates } from './pwa'
import { googleOAuthReturn, navigationPending } from '../router'

const store = useWorkspace()
const router = useRouter()
const route = useRoute()
const starting = ref(true)
const finishingLogin = ref(false)
const relayed = ref(false)
const loginError = ref('')
const routeError = ref('')
const renderingFailed = ref(false)
const update = ref<() => void>()
let timer: ReturnType<typeof setTimeout>
let unregister: (() => void) | undefined
const stopError = router.onError(() => {
  routeError.value = 'تعذّر فتح الصفحة. تحقّق من الاتصال أو أعد تحميل زَاد.'
})
onErrorCaptured(() => {
  renderingFailed.value = true
  routeError.value = 'توقّف عرض هذه الصفحة. أعد فتحها أو ارجع إلى الرئيسية.'
  return false
})
watch([() => route.name, () => store.user?.role], ([name, role]) => {
  if (name === 'admin' && role && role !== 'admin') {
    void router.replace({ name: 'home' }).then(() => { routeError.value = 'إدارة الرحلة متاحة للمشرفين فقط.' })
  }
})
watch(() => route.path, () => {
  renderingFailed.value = false
  routeError.value = ''
  document.getElementById('main-content')?.focus({ preventScroll: true })
}, { flush: 'post' })

function onVisible() {
  if (document.visibilityState === 'visible') store.refreshClock(true)
}
function guardClose(event: BeforeUnloadEvent) {
  event.preventDefault()
  event.returnValue = true
}
watch(() => store.hasPending, pending => {
  if (pending) addEventListener('beforeunload', guardClose)
  else removeEventListener('beforeunload', guardClose)
}, { flush: 'sync' })
function scheduleClock() {
  clearTimeout(timer)
  const left = store.millisecondsLeft
  const delay = left > 0 ? (left % 60_000 || 60_000) + 5 : 16_000
  timer = setTimeout(() => { store.refreshClock(); scheduleClock() }, delay)
}
watch(() => store.workspace?.clock, scheduleClock)
function refreshPage() { if (!store.hasPending) location.reload() }

onMounted(async () => {
  addEventListener('online', store.connectivity)
  addEventListener('offline', store.connectivity)
  document.addEventListener('visibilitychange', onVisible)
  const match = location.hash.match(/^#\/auth-return\?ticket=([a-f0-9]+)$/)
  const google = adapter.demo ? null : googleOAuthReturn
  if (match || google) {
    finishingLogin.value = true
    await router.replace({ name: 'home' })
    try {
      const callback = google ?? (match && { ticket: match[1] })
      if (!adapter.demo && callback && relayCallback(callback)) {
        relayed.value = true
        return
      }
      if (google) await finishGoogleLogin(google.code, google.state)
      else if (match) await adapter.finishLogin(match[1])
    } catch (error) { loginError.value = error instanceof Error ? error.message : 'تعذّر إتمام تسجيل الدخول.' }
    finally { finishingLogin.value = false }
  }
  await store.load()
  starting.value = false
  unregister = await registerUpdates(apply => { update.value = apply })
})
onUnmounted(() => {
  clearTimeout(timer)
  stopError()
  unregister?.()
  removeEventListener('online', store.connectivity)
  removeEventListener('offline', store.connectivity)
  removeEventListener('beforeunload', guardClose)
  document.removeEventListener('visibilitychange', onVisible)
})
</script>

<template>
  <main v-if="starting || (!store.user && (store.loading || (hasSession() && store.error)))" class="startup">
    <section class="card startup-card">
      <BrandMark />
      <p v-if="relayed">ارجع إلى التبويب السابق لإكمال الحفظ.</p>
      <template v-else-if="store.error">
        <p role="alert">{{ store.error }}</p>
        <button class="button primary" @click="store.load()">إعادة الاتصال</button>
      </template>
      <LoadingState v-else :label="finishingLogin ? 'جارٍ إكمال تسجيل الدخول…' : 'جارٍ تحميل زَاد…'" :rows="3" />
    </section>
  </main>
  <LoginPage v-else-if="!store.user" :error="loginError || store.sessionMessage" :update="update" />
  <AppShell v-else>
    <LoadingState v-if="navigationPending || (store.loading && route.name !== 'journey')" class="workspace-loading shell-loading"
      :label="navigationPending ? 'جارٍ فتح الصفحة…' : 'جارٍ تحديث بيانات الرحلة…'" />
    <div v-if="update" class="notice update-notice">
      {{ store.hasPending ? 'يتوفر تحديث بعد حفظ تغييراتك.' : 'يتوفر تحديث لزَاد.' }}
      <button class="button small" :disabled="store.hasPending" @click="update()">تحديث</button>
    </div>
    <SyncNotice />
    <div v-if="store.error" class="notice error" role="alert">{{ store.error }} <button class="button small" @click="store.load()">إعادة المحاولة</button></div>
    <div v-if="routeError" class="notice error" role="alert">{{ routeError }}
      <button class="button small" @click="renderingFailed = false; routeError = ''">إغلاق</button>
      <button class="button small" :disabled="store.hasPending" @click="refreshPage">إعادة التحميل</button>
    </div>
    <RouterView v-if="!renderingFailed" />
  </AppShell>
</template>
