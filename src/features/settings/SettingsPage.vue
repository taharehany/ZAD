<script setup lang="ts">
import { ref, watch } from "vue";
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
watch(
	() => store.user,
	(user) => {
		displayName.value = user?.displayName ?? "";
		shareProgress.value = Boolean(user?.shareProgress);
	},
	{ immediate: true },
);
async function save() {
	if (pendingAction.value) return;
	saved.value = false;
	error.value = "";
	pendingAction.value = "save";
	try {
		const user = await adapter.updateProfile({
			displayName: displayName.value.trim(),
			shareProgress: shareProgress.value,
		});
		if (store.workspace) store.workspace = { ...store.workspace, user };
		await store.load();
		saved.value = true;
	} catch (problem) {
		error.value =
			problem instanceof Error ? problem.message : "تعذّر حفظ الإعدادات.";
	} finally {
		pendingAction.value = undefined;
	}
}
async function logout() {
	if (pendingAction.value) return;
	pendingAction.value = "logout";
	try {
		await adapter.logout();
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
			<h2>المظهر</h2>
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
		<section class="card settings-card">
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
							>يشمل الملخص النسبة الإجمالية والتتابع وحالة الأيام.</small
						></span
					></label
				>
				<p class="inline-note">
					<EyeOff :size="17" /> تفاصيل النشاط والتأملات اليومية خاصة بك.
				</p>
				<p v-if="error" class="notice error" role="alert">{{ error }}</p>
				<p v-if="saved" class="notice success" role="status">
					تم حفظ الإعدادات.
				</p>
				<button
					type="submit"
					class="button primary"
					:disabled="!!pendingAction"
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
