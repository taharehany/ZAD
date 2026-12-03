<script setup lang="ts">
import { ref } from 'vue'
import { LockKeyhole } from 'lucide-vue-next'
import { adapter } from '../../services/api'
import BrandMark from '../../components/ui/BrandMark.vue'

defineProps<{ error?: string }>()
const invite = ref('')
const waiting = ref(false)
const loginError = ref('')
async function login() {
  waiting.value = true
  loginError.value = ''
  try { await adapter.beginLogin(invite.value.trim()) }
  catch (error) { loginError.value = error instanceof Error ? error.message : 'تعذّر تسجيل الدخول.' }
  finally { waiting.value = false }
}
</script>

<template>
  <main class="login-page">
    <section class="card login-card">
      <BrandMark />
      <h1>زَاد</h1>
      <p class="muted">مساحتك الخاصة لمتابعة وردك، يومًا بعد يوم.</p>
      <form class="form-stack" @submit.prevent="login">
        <label>رمز الدعوة <span class="muted">(عند التسجيل لأول مرة)</span><input v-model="invite" dir="ltr" autocomplete="off" maxlength="100" /></label>
        <button type="submit" class="button primary" :disabled="waiting">{{ waiting ? 'جارٍ الاتصال…' : 'متابعة باستخدام Google' }}</button>
        <p v-if="error || loginError" class="notice error" role="alert">{{ loginError || error }}</p>
      </form>
      <div class="login-note"><LockKeyhole :size="15" /> تفاصيل وردك تبقى خاصة بك.</div>
    </section>
  </main>
</template>
