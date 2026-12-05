<script setup lang="ts">
import { computed, ref, watch } from "vue";
import {
	BookOpen,
	CheckCircle2,
	ChevronDown,
	Clock3,
	Heart,
	LoaderCircle,
	LockKeyhole,
	MoonStar,
	NotebookPen,
	Sun,
	WifiOff,
} from "lucide-vue-next";
import { useRoute } from "vue-router";
import { useWorkspace } from "../../stores/workspace";
import { arDate, arNumber, dayDifference } from "../../utils/dates";
import { summarize } from "../../utils/progress";
import type { Activity } from "../../types/domain";
import ProgressRing from "../../components/ui/ProgressRing.vue";
import ActivityRow from "./ActivityRow.vue";

const route = useRoute();
const store = useWorkspace();
const selectedDate = computed(() => String(route.params.date || store.today));
const day = computed(() =>
	store.days.find((day) => day.date === selectedDate.value),
);
const summary = computed(() => day.value && summarize(day.value, store.today));
const future = computed(() => selectedDate.value > store.today);
const editable = computed(() =>
	Boolean(
		day.value &&
		selectedDate.value === store.today &&
		store.millisecondsLeft > 0,
	),
);
const dayNumber = computed(() =>
	store.challenge && day.value
		? dayDifference(store.challenge.startDate, day.value.date) + 1
		: 0,
);
const icons = [Sun, MoonStar, Heart, BookOpen, Heart];
const closed = ref<string[]>([]);
const categories = computed(() => {
	const result = new Map<string, Activity[]>();
	for (const activity of day.value?.activities ?? []) {
		if (!result.has(activity.category)) result.set(activity.category, []);
		result.get(activity.category)?.push(activity);
	}
	return [...result];
});
watch(selectedDate, () => {
	closed.value = [];
});
const stateText = {
	idle: "",
	saving: "جارٍ الحفظ",
	saved: "تم الحفظ",
	offline: "في انتظار الاتصال",
	error: "تعذر الحفظ، حاول مرة أخرى",
};
function toggle(category: string) {
	closed.value = closed.value.includes(category)
		? closed.value.filter((item) => item !== category)
		: [...closed.value, category];
}
function entry(activity: Activity) {
	return day.value?.progress.find((item) => item.activityId === activity.id);
}
</script>

<template>
	<div class="page-intro">
		<span class="eyebrow"
			><BookOpen :size="16" />
			{{
				dayNumber
					? "اليوم " + arNumber(dayNumber) + " من الرحلة"
					: "رحلة الالتزام"
			}}</span
		>
		<h1>{{ selectedDate === store.today ? "ورد اليوم" : "الورد اليومي" }}</h1>
		<p v-if="day">{{ arDate(day.date) }}</p>
	</div>
	<div v-if="store.saveError" class="notice error" role="alert">
		{{ store.saveError }}
		<button
			v-if="editable"
			class="button small"
			:disabled="store.loading"
			@click="store.retry()"
		>
			<LoaderCircle
				v-if="store.loading"
				class="loading-spinner"
				:size="15"
				aria-hidden="true"
			/>
			{{ store.loading ? "جارٍ تحديث البيانات…" : "إعادة المحاولة" }}
		</button>
	</div>
	<section v-if="!day || future" class="card empty">
		<LockKeyhole :size="30" />
		<h2>{{ future ? "هذا اليوم مغلق" : "لا يوجد ورد لهذا اليوم" }}</h2>
		<p>
			{{
				future && day
					? "يفتح الورد في " + arDate(day.date) + "."
					: "اختر يومًا من تقويم الرحلة لعرض تفاصيله."
			}}
		</p>
		<RouterLink :to="{ name: 'journey' }" class="button"
			>تقويم الرحلة</RouterLink
		>
	</section>
	<template v-else-if="summary">
		<div v-if="!editable" class="notice">
			<LockKeyhole :size="17" /> هذا السجل للعرض فقط.
		</div>
		<section class="card daily-overview">
			<div>
				<h2>تقدّم الورد</h2>
				<p>
					{{ arNumber(summary.completed) }} نشاطًا مكتملًا ·
					{{ arNumber(summary.eligible - summary.completed) }} متبقيًا
				</p>
				<span
					v-if="stateText[store.syncState] && selectedDate === store.today"
					class="sync-label"
					:class="store.syncState"
					role="status"
				>
					<WifiOff v-if="!store.online" :size="16" /><CheckCircle2
						v-else-if="store.syncState === 'saved'"
						:size="16"
					/>
					<LoaderCircle
						v-else-if="store.syncState === 'saving'"
						class="loading-spinner"
						:size="16"
						aria-hidden="true"
					/>
					<Clock3 v-else :size="16" />{{ stateText[store.syncState] }}
				</span>
			</div>
			<ProgressRing :value="summary.completion" />
		</section>
		<Transition
			><div
				v-if="summary.state === 'complete'"
				class="notice success"
				role="status"
			>
				<CheckCircle2 :size="20" /> تقبل الله منك، وأعانك على المداومة.
			</div></Transition
		>
		<div v-if="!categories.length" class="card empty">
			لم تُضف أنشطة إلى هذا اليوم.
		</div>
		<section
			v-for="([category, activities], index) in categories"
			:key="category"
			class="card category-card"
		>
			<button
				type="button"
				class="category-toggle"
				:aria-expanded="!closed.includes(category)"
				@click="toggle(category)"
			>
				<span class="section-icon"
					><component :is="icons[index % icons.length]" :size="19" /></span
				><strong>{{ category }}</strong
				><span class="muted">{{ arNumber(activities.length) }} أنشطة</span
				><ChevronDown
					:size="18"
					:class="{ collapsed: closed.includes(category) }"
				/>
			</button>
			<div v-show="!closed.includes(category)" class="activity-list">
				<ActivityRow
					v-for="activity in activities"
					:key="activity.id"
					:activity="activity"
					:entry="entry(activity)"
					:editable="editable"
					@change="(value, status) => store.edit(activity, value, status)"
				/>
			</div>
		</section>
		<section class="card reflection">
			<header class="heading-group">
				<span class="section-icon gold"><NotebookPen :size="19" /></span>
				<div>
					<h2>تأمّل اليوم</h2>
					<p>مساحة خاصة لتدوين ما أحببت أن تتذكره.</p>
				</div>
			</header>
			<textarea
				v-if="editable"
				:value="day.reflection?.text"
				rows="4"
				maxlength="2000"
				placeholder="ما الذي أعانك على المداومة اليوم؟"
				aria-label="تأمّل اليوم"
				@input="store.reflect(($event.target as HTMLTextAreaElement).value)"
			></textarea>
			<p v-else class="preserve-line">
				{{ day.reflection?.text || "لا يوجد تأمّل لهذا اليوم." }}
			</p>
		</section>
	</template>
</template>
