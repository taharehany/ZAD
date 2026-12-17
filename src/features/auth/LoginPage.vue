<script setup lang="ts">
import { onMounted, ref } from "vue";
import { LoaderCircle, LockKeyhole } from "lucide-vue-next";
import { adapter } from "../../services/api";
import { renewSession } from "../../services/api/reauth";
import { useWorkspace } from "../../stores/workspace";
import BrandMark from "../../components/ui/BrandMark.vue";

defineProps<{ error?: string; update?: () => void }>();
const store = useWorkspace();
const configured = adapter.demo || Boolean(import.meta.env.VITE_APPS_SCRIPT_URL);
const invite = ref("");
const waiting = ref(false);
const loginError = ref("");
const openSignup = ref(false);
onMounted(async () => {
  document.title = "تسجيل الدخول | زَاد";
  if (store.hasPending || !configured || !store.online) return;
	try {
		openSignup.value = await adapter.registrationOpen();
	} catch {
		// Older deployments and offline browsers can still show the standard form.
	}
});
function discardPending() {
  if (window.confirm("ستفقد التغييرات غير المحفوظة. هل تريد تجاهلها؟")) store.reset();
}
async function login() {
	if (waiting.value) return;
	waiting.value = true;
	loginError.value = "";
	try {
		if (store.hasPending) {
      await renewSession();
      await store.load();
    } else await adapter.beginLogin(invite.value.trim());
	} catch (error) {
		loginError.value =
			error instanceof Error ? error.message : "تعذّر تسجيل الدخول.";
	} finally {
		waiting.value = false;
	}
}
</script>

<template>
	<main class="login-page">
		<section class="card login-card">
			<div class="login-banner"><BrandMark /><h1>زَاد</h1></div>
			<p class="muted">مساحتك الخاصة لمتابعة وردك، يومًا بعد يوم.</p>
			<div v-if="update && !store.hasPending" class="notice update-notice" role="status">
				يتوفر تحديث لزَاد.
				<button class="button small" type="button" @click="update()">
					تحديث
				</button>
			</div>
			<form class="form-stack" @submit.prevent="login">
				<label v-if="!store.hasPending"
					>رمز الدعوة
					<span class="muted">{{
						openSignup ? "(اختياري)" : "(للانضمام إلى رحلة)"
					}}</span
					><input
						v-model="invite"
						:disabled="waiting"
						dir="ltr"
						autocomplete="off"
						spellcheck="false"
						maxlength="100"
				/></label>
				<p v-if="store.hasPending" class="notice">تغييراتك باقية مؤقتًا في هذا التبويب. سجّل الدخول بالحساب نفسه في النافذة الجديدة، ولا تغلق هذه الصفحة.</p>
        <p v-else class="muted login-hint">{{ openSignup ? 'يمكنك إنشاء حساب دون دعوة، ثم يضيفك المشرف إلى رحلة.' : 'لديك حساب؟ اترك الحقل فارغًا. للتسجيل لأول مرة أدخل رمز الدعوة من مشرف الرحلة.' }}</p>
        <p v-if="!store.online" class="notice">أنت الآن دون اتصال. اتصل بالإنترنت لتسجيل الدخول وتحميل وردك.</p>
        <p v-else-if="!configured" class="notice">لم تُربط خدمة تسجيل الدخول بعد. تواصل مع مشرف زَاد.</p>
        <button type="submit" class="button primary" :disabled="waiting || !store.online || !configured">
					<LoaderCircle
						v-if="waiting"
						class="loading-spinner"
						:size="17"
						aria-hidden="true"
					/>
					{{
						waiting ? "جارٍ الاتصال بـ Google…" : "متابعة باستخدام Google"
					}}
				</button>
				<span v-if="waiting" class="sr-only" role="status"
					>جارٍ الاتصال بـ Google…</span
				>
				<p v-if="error || loginError" class="notice error" role="alert">
					{{ loginError || error }}
				</p>
			<button v-if="store.hasPending" class="text-link" type="button" :disabled="waiting" @click="discardPending">تجاهل التغييرات</button>
      </form>
			<div class="login-note">
				<LockKeyhole :size="15" /> مشاركة ملخصك اختيارية. لا يرى الرفقاء تفاصيل وردك أو تأمّلاتك.
			</div>
		</section>
	</main>
</template>

<style scoped>
.login-banner { margin: calc(-1 * var(--pad)) calc(-1 * var(--pad)) var(--lg); background: #0a5149 url('../../assets/twilight.svg') left center / auto 100% no-repeat; color: #fff; display: flex; align-items: center; gap: 6px; min-height: 154px; padding: var(--md) }
.login-banner .brand-mark { background: transparent; width: 40px; height: 40px }
.login-banner h1 { margin: 0; font-size: 2rem }
.login-hint { font-size: var(--small); text-align: start }
.login-page .form-stack { margin-block-start: var(--lg) }
@media (max-width: 380px) { .login-banner { min-height: 120px } }
</style>
