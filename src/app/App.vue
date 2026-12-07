<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useWorkspace } from '../stores/workspace'
import { adapter, finishGoogleLogin, hasSession } from '../services/api'
import AppShell from '../components/layout/AppShell.vue'
import BrandMark from '../components/ui/BrandMark.vue'
import LoadingState from '../components/ui/LoadingState.vue'
import LoginPage from '../features/auth/LoginPage.vue'
import { registerUpdates } from './pwa'
import { googleOAuthReturn, navigationPending } from '../router'

const store = useWorkspace()
const router = useRouter()
const route = useRoute()
const starting = ref(true)
const finishingLogin = ref(false)
const loginError = ref('')
const update = ref<() => void>()
let timer: ReturnType<typeof setInterval>

watch(() => [route.name, store.user?.role], ([name, role]) => {
  if (name === 'admin' && role && role !== 'admin') void router.replace({ name: 'home' })
})

function onVisible() {
  if (document.visibilityState === 'visible') {
    store.refreshClock()
    if (!store.loading) void store.load()
  }
}
onMounted(async () => {
  addEventListener('online', store.connectivity)
  addEventListener('offline', store.connectivity)
  document.addEventListener('visibilitychange', onVisible)
  timer = setInterval(store.refreshClock, 1000)
  const match = location.hash.match(/^#\/auth-return\?ticket=([a-f0-9]+)$/)
  const google = adapter.demo ? null : googleOAuthReturn
  if (match || google) {
    finishingLogin.value = true
    await router.replace({ name: 'home' })
    try {
      if (google) await finishGoogleLogin(google.code, google.state)
      else if (match) await adapter.finishLogin(match[1])
    }
    catch (error) { loginError.value = error instanceof Error ? error.message : 'تعذّر إتمام تسجيل الدخول.' }
    finally { finishingLogin.value = false }
  }
  await store.load()
  starting.value = false
  void registerUpdates(apply => { update.value = apply })
})
onUnmounted(() => {
  clearInterval(timer)
  removeEventListener('online', store.connectivity)
  removeEventListener('offline', store.connectivity)
  document.removeEventListener('visibilitychange', onVisible)
})
</script>

<template>
  <main v-if="starting || (!store.user && (store.loading || (hasSession() && store.error)))" class="startup">
    <section class="card startup-card">
      <BrandMark />
      <template v-if="store.error">
        <p role="alert">{{ store.error }}</p>
        <button class="button primary" @click="store.load()">إعادة الاتصال</button>
      </template>
      <LoadingState v-else :label="finishingLogin ? 'جارٍ إكمال تسجيل الدخول…' : 'جارٍ تحميل زَاد…'" :rows="3" />
    </section>
  </main>
  <LoginPage v-else-if="!store.user && !adapter.demo" :error="loginError" :update="update" />
  <AppShell v-else>
    <LoadingState v-if="navigationPending || (store.loading && route.name !== 'journey')" class="workspace-loading shell-loading"
      :label="navigationPending ? 'جارٍ فتح الصفحة…' : 'جارٍ تحديث بيانات الرحلة…'" />
    <div v-if="update" class="notice update-notice" role="status">يتوفر تحديث لزَاد. <button class="button small" @click="update()">تحديث</button></div>
    <div v-if="store.error" class="notice error" role="alert">{{ store.error }} <button class="button small" @click="store.load()">إعادة المحاولة</button></div>
    <RouterView />
  </AppShell>
</template>
