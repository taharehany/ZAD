<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from "vue";
import { Plus, ShieldCheck } from "lucide-vue-next";
import LoadingState from "../../components/ui/LoadingState.vue";
import { adapter } from "../../services/api";
import { useWorkspace } from "../../stores/workspace";
import { addDays, arNumber, dateKey } from "../../utils/dates";
import SharedReport from "./SharedReport.vue";
import type {
	Activity,
	ActivityType,
	AdminAction,
	AdminData,
	Challenge,
} from "../../types/domain";

const store = useWorkspace();
const data = ref<AdminData>();
const editor = ref<HTMLElement>();
function focusEditor() {
  void nextTick(() => {
    editor.value?.scrollIntoView({ block: "start" });
    editor.value?.querySelector("input")?.focus({ preventScroll: true });
  });
}
const selected = ref("");
const panel = ref<
	"challenges" | "activities" | "members" | "invitations" | "reports"
>("challenges");
const panels = {
	challenges: "التحديات",
	activities: "الأنشطة",
	members: "المشاركون",
	invitations: "الدعوات",
	reports: "التقارير",
} as const;
const types: Record<ActivityType, string> = {
	boolean: "خانة اختيار",
	counter: "عدّاد",
	pages: "صفحات",
	verses: "آيات",
	minutes: "دقائق",
	custom: "هدف مخصص",
};
const freshChallenge = () => ({
	id: "",
	name: "",
	description: "",
	startDate: dateKey(Date.now(), "Africa/Cairo"),
	duration: 30,
	timezone: "Africa/Cairo",
});
const form = ref(freshChallenge());
const seed = ref(true);
const scheduleLocked = computed(() => Boolean(form.value.id && data.value?.challenges.find(item => item.id === form.value.id)?.status !== "upcoming"));
const freshActivity = () => ({
	id: "",
	challengeId: selected.value,
	category: "",
	title: "",
	type: "boolean" as ActivityType,
	target: 1,
	unit: "",
	sortOrder: 0,
	active: true,
});
const activity = ref(freshActivity());
const invite = ref({
	expiry: addDays(dateKey(Date.now(), "Africa/Cairo"), 7),
	maxUses: 1,
});
const code = ref("");

const loading = ref(false);
const loadError = ref("");
const error = ref("");
const message = ref("");
const pendingAction = ref<AdminAction["kind"]>();
const busy = computed(() => pendingAction.value !== undefined);
const actionLabels: Record<AdminAction["kind"], string> = {
	challenge: "جارٍ حفظ التحدي…",
	activity: "جارٍ حفظ النشاط…",
	membership: "جارٍ تحديث العضوية…",
	user: "جارٍ تحديث الحساب…",
	invite: "جارٍ إنشاء رمز الدعوة…",
	revoke: "جارٍ إلغاء الدعوة…",
};
const activities = computed(() =>
	[
		...new Map(
			(data.value?.activities ?? [])
				.filter((row) => row.challengeId === selected.value)
				.map((row) => [row.id, row]),
		).values(),
	].sort((a, b) => a.sortOrder - b.sortOrder),
);
const member = (userId: string) =>
	data.value?.memberships.some(
		(row) =>
			row.challengeId === selected.value &&
			row.userId === userId &&
			row.status === "active",
	) ?? false;
const showError = (problem: unknown) => {
  if (store.handleAuth(problem)) return;
	error.value =
		problem instanceof Error ? problem.message : "تعذّر تنفيذ الطلب.";
};

async function load() {
	if (store.user?.role !== "admin" || loading.value) return;
	loading.value = true;
	loadError.value = "";
	try {
		data.value = await adapter.admin();
    if (!selected.value && data.value.challenges.some(item => item.id === store.challenge?.id)) selected.value = store.challenge?.id ?? "";
		if (!selected.value) selected.value = data.value.challenges[0]?.id ?? "";
	} catch (problem) {
		if (store.handleAuth(problem)) return;
		loadError.value =
			problem instanceof Error
				? problem.message
				: "تعذّر تحميل بيانات الإدارة.";
	} finally {
		loading.value = false;
	}
}
onMounted(load);
watch(selected, () => {
	activity.value = freshActivity();
	code.value = "";
});
async function mutate(action: AdminAction) {
	if (busy.value || loading.value) return false;
  if (action.kind === "user" && !action.active && !window.confirm("هل تريد تعطيل الحساب وإنهاء جلساته؟")) return false;
  if (action.kind === "membership" && !action.active && !window.confirm("هل تريد إلغاء عضوية هذا المشارك في الرحلة؟")) return false;
  if (action.kind === "revoke" && !window.confirm("هل تريد إلغاء الدعوة؟ لن يعود الرمز صالحًا.")) return false;
	pendingAction.value = action.kind;
	error.value = message.value = "";
	try {
		const result = await adapter.administer(action);
		code.value = result.code ?? "";
    if (action.kind === "challenge" && !action.challenge.id) form.value = freshChallenge();
		await load();
		await store.load();
		message.value = "تم حفظ التغيير.";
		return true;
	} catch (problem) {
		showError(problem);
		return false;
	} finally {
		pendingAction.value = undefined;
	}
}
function editChallenge(item: Challenge) {
	form.value = { ...item };
	selected.value = item.id;
  focusEditor();
}
function editActivity(item: Activity) {
	activity.value = { ...item };
  focusEditor();
}
async function saveActivity() {
	if (
		await mutate({
			kind: "activity",
			activity: { ...activity.value, challengeId: selected.value },
		})
	)
		activity.value = freshActivity();
}
</script>

<template>
	<div v-if="store.user?.role === 'admin'" class="admin-page">
		<div class="page-intro">
			<span class="eyebrow"><ShieldCheck :size="16" /> صلاحيات المشرف</span>
			<h1>إدارة الرحلة</h1>
			<p>أدر التحديات والأنشطة وعضوية الرفقاء.</p>
		</div>
		<LoadingState
			v-if="loading && !pendingAction"
			class="card loading-card"
			label="جارٍ تحميل بيانات الإدارة…"
			:rows="data ? undefined : 3"
		/>
		<div v-if="loadError" class="notice error" role="alert">
			{{ loadError }}
			<button
				class="button small"
				:disabled="loading || busy"
				@click="load()"
			>
				إعادة المحاولة
			</button>
		</div>
		<template v-if="data">
			<div class="admin-tabs" role="group" aria-label="أقسام الإدارة">
				<button
					v-for="(label, key) in panels"
					:key="key"
					class="button"
					:disabled="busy"
					:aria-pressed="panel === key"
					:class="{ selected: panel === key }"
					@click="
						panel = key;
						error = '';
						message = '';
					"
				>
					{{ label }}
				</button>
			</div>
			<LoadingState
				v-if="pendingAction"
				class="workspace-loading"
				:label="actionLabels[pendingAction]"
			/>
			<p v-if="error" class="notice error" role="alert">{{ error }}</p>
			<p v-if="message" class="notice success" role="status">
				{{ message }}
			</p>
			<label v-if="panel !== 'challenges'" class="admin-select"
				>التحدي<select v-model="selected" :disabled="busy">
					<option disabled value="">اختر تحديًا</option>
					<option
						v-for="item in data.challenges"
						:key="item.id"
						:value="item.id"
					>
						{{ item.name }}
					</option>
				</select></label
			>

			<div v-if="panel === 'challenges'" class="two-columns admin-columns">
				<section class="card settings-card">
					<h2>التحديات</h2>
					<button class="button small" @click="form = freshChallenge(); focusEditor()">
						<Plus :size="17" /> تحدٍّ جديد
					</button>
					<div
						v-for="item in data?.challenges"
						:key="item.id"
						class="admin-row"
					>
						<strong>{{ item.name }}</strong
						><button class="button small" @click="editChallenge(item)">
							تعديل
						</button>
					</div>
				</section>
				<section ref="editor" class="card settings-card admin-editor">
					<h2>{{ form.id ? "تعديل التحدي" : "إنشاء تحدٍّ" }}</h2>
					<form :inert="busy"
						class="form-stack"
						@submit.prevent="
							mutate({
								kind: 'challenge',
								challenge: form,
								seedDefaults: seed,
							})
						"
					>
						<label
							>اسم التحدي<input
								v-model.trim="form.name" minlength="2"
								required
								maxlength="100"
						/></label>
						<label
							>الوصف<textarea
								v-model="form.description"
								rows="2"
								maxlength="500"
							></textarea>
						</label>
						<div class="form-columns">
							<label
								>تاريخ الانطلاق<input
									v-model="form.startDate" :disabled="scheduleLocked"
									required
									type="date" /></label
							><label
								>المدة بالأيام<input
									v-model.number="form.duration" :disabled="scheduleLocked"
									required
									type="number"
									min="1"
									max="90"
							/></label>
						</div>
						<label
							>المنطقة الزمنية<input
								v-model.trim="form.timezone" :disabled="scheduleLocked"
								required
								dir="ltr"
								placeholder="Africa/Cairo"
						/></label>
						<p v-if="scheduleLocked" class="muted">لا يمكن تغيير موعد الرحلة أو مدتها أو توقيتها بعد انطلاقها.</p>
          <label v-if="!form.id" class="toggle-row"
							><input v-model="seed" type="checkbox" /> إضافة الأنشطة
							الافتراضية</label
						><button class="button primary" :disabled="busy">
							حفظ التحدي
						</button>
					</form>
				</section>
			</div>

			<div
				v-else-if="panel === 'activities' && selected"
				class="two-columns admin-columns"
			>
				<section class="card settings-card">
					<h2>قوالب الأنشطة</h2>
          <p v-if="!activities.length" class="muted">أضف أول نشاط لهذه الرحلة.</p>
					<button class="button small" @click="activity = freshActivity(); focusEditor()">
						<Plus :size="17" /> نشاط جديد
					</button>
					<div v-for="item in activities" :key="item.id" class="admin-row">
						<span
							><strong>{{ item.title }}</strong
							><small
								>{{ item.category }} ·
								{{
									item.active
										? arNumber(item.target) + " " + item.unit
										: "غير فعّال"
								}}</small
							></span
						><button class="button small" @click="editActivity(item)">
							تعديل
						</button>
					</div>
				</section>
				<section ref="editor" class="card settings-card admin-editor">
					<h2>{{ activity.id ? "تعديل النشاط" : "إضافة نشاط" }}</h2>
					<p class="muted">تبدأ التعديلات غدًا إذا كانت الرحلة قد بدأت.</p>
					<form :inert="busy" class="form-stack" @submit.prevent="saveActivity">
						<label
							>العنوان<input
								v-model.trim="activity.title"
								required
								maxlength="100" /></label
						><label
							>الفئة<input
								v-model.trim="activity.category"
								required
								maxlength="70"
						/></label>
						<label
							>النوع<select v-model="activity.type">
								<option
									v-for="(title, key) in types"
									:key="key"
									:value="key"
								>
									{{ title }}
								</option>
							</select></label
						>
						<div v-if="activity.type !== 'boolean'" class="form-columns">
							<label
								>الهدف<input
									v-model.number="activity.target"
									required
									type="number"
									min="1"
									max="1000000" /></label
							><label
								>الوحدة<input
									v-model.trim="activity.unit"
									maxlength="30"
							/></label>
						</div>
						<label
							>الترتيب<input
								v-model.number="activity.sortOrder"
								type="number"
								min="0"
								max="500"
								required
						/></label>
						<label class="toggle-row"
							><input v-model="activity.active" type="checkbox" /> نشاط
							فعّال</label
						><button class="button primary" :disabled="busy">
							حفظ النشاط
						</button>
					</form>
				</section>
			</div>

			<section v-else-if="panel === 'members'" class="card settings-card">
				<h2>عضوية الرفقاء</h2>
				<div
					v-for="person in data?.users"
					:key="person.id"
					class="admin-row"
				>
					<span
						><strong>{{ person.displayName }}</strong
						><small
							>{{ person.active ? "حساب فعّال" : "حساب معطّل" }} ·
							{{ person.role === "admin" ? "مشرف" : "مشارك" }}</small
						></span
					>
					<div class="row-actions">
						<button
							v-if="selected"
							class="button small"
							:disabled="busy"
							@click="
								mutate({
									kind: 'membership',
									challengeId: selected,
									userId: person.id,
									active: !member(person.id),
								})
							"
						>
							{{
								member(person.id)
									? "إزالة من التحدي"
									: "إضافة إلى التحدي"
							}}
						</button>
						<button
							v-if="person.id !== store.user?.id"
							class="button small"
							:disabled="busy"
							@click="
								mutate({
									kind: 'user',
									userId: person.id,
									active: !person.active,
								})
							"
						>
							{{ person.active ? "تعطيل الحساب" : "تفعيل الحساب" }}
						</button>
					</div>
				</div>
			</section>

			<div
				v-else-if="panel === 'invitations' && selected"
				class="two-columns"
			>
				<section class="card settings-card">
					<h2>إنشاء دعوة</h2>
					<form :inert="busy"
						class="form-stack"
						@submit.prevent="
							mutate({
								kind: 'invite',
								challengeId: selected,
								expiresAt: new Date(
									invite.expiry + 'T23:59:59',
								).toISOString(),
								maxUses: invite.maxUses,
							})
						"
					>
						<label
							>تاريخ الانتهاء (بتوقيت جهازك)<input
								v-model="invite.expiry"
								type="date"
								required /></label
						><label
							>عدد الاستخدامات<input
								v-model.number="invite.maxUses"
								type="number"
								min="1"
								max="100"
								required
						/></label>
						<button class="button primary" :disabled="busy">
							أنشئ رمز دعوة
						</button>
						<label v-if="code"
							>انسخ الرمز الآن<input
								:value="code"
								readonly
								dir="ltr"
								@focus="($event.target as HTMLInputElement).select()"
						/></label>
					</form>
				</section>
				<section class="card settings-card">
					<h2>الدعوات الصادرة</h2>
          <p v-if="!data.invitations.some(item => item.challengeId === selected)" class="muted">لم تُنشئ دعوات لهذه الرحلة بعد.</p>
					<div
						v-for="item in data?.invitations.filter(
							(row) => row.challengeId === selected,
						)"
						:key="item.id"
						class="admin-row"
					>
						<span
							><strong>{{
								item.active &&
								Date.parse(item.expiresAt) > Date.now() &&
								item.usageCount < item.maxUses
									? "متاحة"
									: "مغلقة"
							}}</strong
							><small
								>{{ arNumber(item.usageCount) }} /
								{{ arNumber(item.maxUses) }} استخدام ·
								{{
									new Date(item.expiresAt).toLocaleDateString("ar-EG")
								}}</small
							></span
						>
						<button
							v-if="item.active"
							class="button small"
							:disabled="busy"
							@click="mutate({ kind: 'revoke', invitationId: item.id })"
						>
							إلغاء
						</button>
					</div>
				</section>
			</div>

			<SharedReport v-else-if="panel === 'reports' && selected" :id="selected" />
      <p v-else class="card empty">أنشئ تحديًا أولًا لتتمكّن من إدارة هذا القسم.</p>
		</template>
	</div>
</template>

<style scoped>
.admin-page { padding-block-end: 12px }
.admin-editor { scroll-margin-block-start: 14px }
@media (max-width: 710px) {
  .admin-editor { grid-row: 1 }
}
</style>
