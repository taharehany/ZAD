<script setup lang="ts">
import { onMounted, ref } from "vue";
import { LoaderCircle, LockKeyhole } from "lucide-vue-next";
import { adapter } from "../../services/api";
import BrandMark from "../../components/ui/BrandMark.vue";

defineProps<{ error?: string; update?: () => void }>();
const invite = ref("");
const waiting = ref(false);
const loginError = ref("");
const openSignup = ref(false);
onMounted(async () => {
	try {
		openSignup.value = await adapter.registrationOpen();
	} catch {
		// Older deployments and offline browsers can still show the standard form.
	}
});
async function login() {
	if (waiting.value) return;
	waiting.value = true;
	loginError.value = "";
	try {
		await adapter.beginLogin(invite.value.trim());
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
			<BrandMark />
			<h1>زَاد</h1>
			<p class="muted">مساحتك الخاصة لمتابعة وردك، يومًا بعد يوم.</p>
			<div v-if="update" class="notice update-notice" role="status">
				يتوفر تحديث لزَاد.
				<button class="button small" type="button" @click="update()">
					تحديث
				</button>
			</div>
			<form class="form-stack" @submit.prevent="login">
				<!-- <label
					>رمز الدعوة
					<span class="muted">{{
						openSignup ? "(اختياري)" : "(عند التسجيل لأول مرة)"
					}}</span
					><input
						v-model="invite"
						:disabled="waiting"
						dir="ltr"
						autocomplete="off"
						maxlength="100"
				/></label> -->
				<button type="submit" class="button primary" :disabled="waiting">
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
			</form>
			<div class="login-note">
				<LockKeyhole :size="15" /> تفاصيل وردك تبقى خاصة بك.
			</div>
		</section>
	</main>
</template>
