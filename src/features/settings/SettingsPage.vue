<script setup lang="ts">
import { computed, ref, watch } from "vue";
import {
	EyeOff,
	LoaderCircle,
	LogOut,
	Monitor,
	Moon,
	Settings,
	ShieldCheck,
	Sun,
} from "lucide-vue-next";
import { theme, type Theme } from "../../composables/theme";
import { ApiError } from "../../services/storage/adapter";
import { adapter } from "../../services/api";
import { useWorkspace } from "../../stores/workspace";

const store = useWorkspace();
const displayName = ref("");
const shareProgress = ref(false);
const pendingAction = ref<"save" | "logout">();
const error = ref("");
const saved = ref(false);
const options: { id: Theme; label: string; icon: typeof Sun }[] = [
	{ id: "light", label: "فاتح", icon: Sun },
	{ id: "dark", label: "داكن", icon: Moon },
	{ id: "system", label: "حسب الجهاز", icon: Monitor },
];
const dirty = computed(() =>
	displayName.value !== store.user?.displayName || shareProgress.value !== store.user?.shareProgress,
);
watch(() => store.user, (user, previous) => {
	const sameAccount = previous && previous.id === user?.id;
	if (!sameAccount || displayName.value === previous.displayName)
		displayName.value = user?.displayName ?? "";
	if (!sameAccount || shareProgress.value === previous.shareProgress)
		shareProgress.value = Boolean(user?.shareProgress);
}, { immediate: true });
watch([displayName, shareProgress], () => { saved.value = false; });
async function save() {
	if (pendingAction.value) return;
	saved.value = false;
	error.value = "";
	pendingAction.value = "save";
	try {
		const user = await adapter.updateProfile({
			displayName: displayName.value.trim(),
			shareProgress: shareProgress.value,
			expectedShareProgress: store.user?.shareProgress,
		});
		if (!store.workspace || user.id !== store.user?.id) return;
		displayName.value = user.displayName;
		store.workspace = {
			...store.workspace, user,
			participants: store.workspace.participants.filter(person => person.id !== user.id || user.shareProgress),
		};
		await store.load();
		saved.value = true;
	} catch (problem) {
		if (store.handleAuth(problem)) return;
		if (problem instanceof ApiError && problem.code === "CONFLICT") await store.load();
		error.value =
			problem instanceof Error ? problem.message : "تعذّر حفظ الإعدادات.";
	} finally {
		pendingAction.value = undefined;
	}
}
async function logout() {
	if (pendingAction.value) return;
	if (store.hasPending && !window.confirm("لديك تغييرات لم تُحفظ. هل تريد تجاهلها وتسجيل الخروج؟")) return;
  pendingAction.value = "logout";
	try {
		await adapter.logout();
  } catch {
    store.sessionMessage = "خرجت من هذا الجهاز. تعذّر تأكيد إنهاء الجلسة على الخادم.";
	} finally {
		store.reset();
		pendingAction.value = undefined;
	}
}
</script>

<template>
	<div class="page-intro">
		<span class="eyebrow"><Settings :size="16" /> تفضيلاتي</span>
		<h1>الإعدادات</h1>
		<p>خصّص مظهر زَاد وحدّد ما تودّ مشاركته.</p>
	</div>
	<div class="settings-grid">
		<section class="card settings-card">
			<h2>المظهر</h2><p class="muted">يُطبّق اختيارك فورًا على هذا الجهاز.</p>
			<div class="theme-options" role="group" aria-label="مظهر التطبيق">
				<button
					v-for="option in options"
					:key="option.id"
					class="button"
					:class="{ selected: theme === option.id }"
					:aria-pressed="theme === option.id"
					@click="theme = option.id"
				>
					<component :is="option.icon" :size="18" />{{ option.label }}
				</button>
			</div>
		</section>
		<section class="card settings-card account">
			<h2>الحساب والخصوصية</h2>
			<form class="form-stack" @submit.prevent="save">
				<label
					>اسم العرض<input
						v-model="displayName"
						:disabled="!!pendingAction"
						required
						minlength="2"
						maxlength="70"
				/></label>
				<label class="toggle-row"
					><input
						v-model="shareProgress"
						type="checkbox"
						:disabled="!!pendingAction"
					/><span
						><strong>مشاركة ملخص تقدّمي مع الرفقاء</strong
						><small
							>يرى الرفقاء والمشرف اسمك ومتوسط الإنجاز والتتابع وحالة الأيام، ويمكن للمشرف تصدير الملخص.</small
						></span
					></label
				>
				<p class="inline-note">
					<EyeOff :size="17" /> لا تظهر أنشطتك أو تأمّلاتك في الملخص.
				</p>
				<p v-if="error" class="notice error" role="alert">{{ error }}</p>
				<p v-if="saved" class="notice success" role="status">
					تم حفظ الإعدادات.
				</p>
				<button
					type="submit"
					class="button primary"
					:disabled="!!pendingAction || !dirty || displayName.trim().length < 2"
				>
					<LoaderCircle
						v-if="pendingAction === 'save'"
						class="loading-spinner"
						:size="17"
						aria-hidden="true"
					/>
					{{
						pendingAction === "save"
							? "جارٍ حفظ الإعدادات…"
							: "حفظ الإعدادات"
					}}
				</button>
			</form>
		</section>
		<section
			v-if="store.user?.role === 'admin' || !adapter.demo"
			class="card settings-card settings-links"
		>
			<RouterLink
				v-if="store.user?.role === 'admin'"
				:to="{ name: 'admin' }"
				class="button"
				><ShieldCheck :size="18" /> إدارة الرحلة</RouterLink
			>
			<button
				v-if="!adapter.demo"
				class="button"
				:disabled="!!pendingAction"
				@click="logout"
			>
				<LoaderCircle
					v-if="pendingAction === 'logout'"
					class="loading-spinner"
					:size="17"
					aria-hidden="true"
				/>
				<LogOut v-else :size="18" />{{
					pendingAction === "logout"
						? "جارٍ تسجيل الخروج…"
						: "تسجيل الخروج"
				}}
			</button>
		</section>
	</div>
	<span v-if="pendingAction" class="sr-only" role="status">{{
		pendingAction === "save" ? "جارٍ حفظ الإعدادات…" : "جارٍ تسجيل الخروج…"
	}}</span>
</template>
