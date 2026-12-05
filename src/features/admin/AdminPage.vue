<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { Download, Plus, ShieldCheck } from "lucide-vue-next";
import LoadingState from "../../components/ui/LoadingState.vue";
import { adapter } from "../../services/api";
import { useWorkspace } from "../../stores/workspace";
import { addDays, arNumber, dateKey } from "../../utils/dates";
import { percentage } from "../../utils/progress";
import type {
	Activity,
	ActivityType,
	AdminAction,
	AdminData,
	Challenge,
	Participant,
} from "../../types/domain";

const store = useWorkspace();
const data = ref<AdminData>();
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
const aggregate = ref<Participant[]>([]);
const loading = ref(false);
const loadError = ref("");
const reportLoading = ref(false);
const reportError = ref("");
const reportVersion = ref(0);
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
	error.value =
		problem instanceof Error ? problem.message : "تعذّر تنفيذ الطلب.";
};

async function load() {
	if (store.user?.role !== "admin" || loading.value) return;
	loading.value = true;
	loadError.value = "";
	try {
		data.value = await adapter.admin();
		if (!selected.value) selected.value = data.value.challenges[0]?.id ?? "";
	} catch (problem) {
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
watch([selected, panel, reportVersion], async ([id, tab], _, onCleanup) => {
	aggregate.value = [];
	reportError.value = "";
	reportLoading.value = Boolean(id && tab === "reports");
	if (!reportLoading.value) return;
	let current = true;
	onCleanup(() => {
		current = false;
	});
	try {
		const rows = await adapter.aggregate(id);
		if (current) aggregate.value = rows;
	} catch (problem) {
		if (current)
			reportError.value =
				problem instanceof Error
					? problem.message
					: "تعذّر تحميل التقارير.";
	} finally {
		if (current) reportLoading.value = false;
	}
});

async function mutate(action: AdminAction) {
	if (busy.value || loading.value) return false;
	pendingAction.value = action.kind;
	error.value = message.value = "";
	try {
		const result = await adapter.administer(action);
		code.value = result.code ?? "";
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
}
function editActivity(item: Activity) {
	activity.value = { ...item };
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
function csvCell(value: string | number) {
	const text = String(value);
	const safe =
		/^[\s\uFEFF]*[=+\-@]/.test(text) || /^[\t\r\n]/.test(text)
			? "'" + text
			: text;
	return '"' + safe.replaceAll('"', '""') + '"';
}
function exportCsv() {
	const rows = [
		["المشارك", "الإنجاز ٪", "التتابع", "أيام مكتملة"],
		...aggregate.value.map((item) => [
			item.displayName,
			percentage(item.completion),
			item.streak,
			item.completedDays,
		]),
	];
	const url = URL.createObjectURL(
		new Blob(
			[
				"\uFEFF" +
					rows.map((row) => row.map(csvCell).join(",")).join("\r\n"),
			],
			{ type: "text/csv;charset=utf-8" },
		),
	);
	const link = document.createElement("a");
	link.href = url;
	link.download = "zad-aggregate.csv";
	link.click();
	setTimeout(() => URL.revokeObjectURL(url), 1000);
}
</script>

<template>
	<div v-if="store.user?.role === 'admin'">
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

			<div v-if="panel === 'challenges'" class="two-columns">
				<section class="card settings-card">
					<h2>التحديات</h2>
					<button class="button small" @click="form = freshChallenge()">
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
				<section class="card settings-card">
					<h2>{{ form.id ? "تعديل التحدي" : "إنشاء تحدٍّ" }}</h2>
					<form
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
								v-model.trim="form.name"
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
									v-model="form.startDate"
									required
									type="date" /></label
							><label
								>المدة بالأيام<input
									v-model.number="form.duration"
									required
									type="number"
									min="1"
									max="90"
							/></label>
						</div>
						<label
							>المنطقة الزمنية<input
								v-model.trim="form.timezone"
								required
								dir="ltr"
								placeholder="Africa/Cairo"
						/></label>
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
				class="two-columns"
			>
				<section class="card settings-card">
					<h2>قوالب الأنشطة</h2>
					<button class="button small" @click="activity = freshActivity()">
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
				<section class="card settings-card">
					<h2>{{ activity.id ? "تعديل النشاط" : "إضافة نشاط" }}</h2>
					<p class="muted">تبدأ التعديلات غدًا إذا كانت الرحلة قد بدأت.</p>
					<form class="form-stack" @submit.prevent="saveActivity">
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
					<form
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

			<section
				v-else-if="panel === 'reports' && selected"
				class="card settings-card"
			>
				<h2>الملخصات المشتركة</h2>
				<p class="muted">يشمل التقرير الرفقاء الذين فعّلوا المشاركة.</p>
				<LoadingState
					v-if="reportLoading"
					class="report-loading"
					label="جارٍ تحميل التقارير…"
					:rows="2"
				/>
				<div v-else-if="reportError" class="notice error" role="alert">
					{{ reportError }}
					<button class="button small" @click="reportVersion++">
						إعادة المحاولة
					</button>
				</div>
				<p v-else-if="!aggregate.length" class="muted">
					لا توجد ملخصات متاحة للمشاركة.
				</p>
				<template v-else>
					<button class="button" @click="exportCsv">
						<Download :size="17" /> تصدير CSV
					</button>
					<div v-for="item in aggregate" :key="item.id" class="admin-row">
						<strong>{{ item.displayName }}</strong
						><span
							>{{ arNumber(percentage(item.completion)) }}٪ ·
							{{ arNumber(item.completedDays) }} أيام مكتملة</span
						>
					</div>
				</template>
			</section>
		</template>
	</div>
</template>
