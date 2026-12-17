<script setup lang="ts">
import { CalendarDays, Flag } from "lucide-vue-next";
import { ref } from "vue";
import LoadingState from "../../components/ui/LoadingState.vue";
import { useWorkspace } from "../../stores/workspace";
import { arDate, arNumber } from "../../utils/dates";
import { percentage } from "../../utils/progress";
import JourneyHelp from "./JourneyHelp.vue";
import CalendarCard from "./CalendarCard.vue";

const store = useWorkspace();
const requestedChallenge = ref("");

async function selectChallenge(id: string) {
	requestedChallenge.value = id;
	try {
		await store.load(id);
	} finally {
		requestedChallenge.value = "";
	}
}
</script>

<template>
	<div class="page-intro">
		<span class="eyebrow"><Flag :size="16" /> تحدياتي</span>
		<h1>رحلة الالتزام</h1>
		<p>استعرض أيام التحدي الحالي ورحلاتك السابقة.</p>
	</div>
	<section v-if="store.challenge" class="card journey-selector">
		<div>
			<h2>{{ store.challenge.name }}</h2>
      <p v-if="store.challenge.description">{{ store.challenge.description }}</p>
      <p v-if="store.stats.eligibleDays.length" class="muted">أنجزت {{ arNumber(percentage(store.stats.fullRate)) }}٪ من أهداف الرحلة بما فيها الأيام القادمة المقرّرة.</p>
			<p class="muted">
				{{ store.challenge.status === 'upcoming' ? 'تبدأ في' : 'بدأت في' }} {{ arDate(store.challenge.startDate) }} ·
				{{ arNumber(store.challenge.duration) }} يومًا · <bdi>{{ store.challenge.timezone }}</bdi>
			</p>
		</div>
		<label v-if="(store.workspace?.challenges.length ?? 0) > 1"
			>اختر رحلة<select
				:value="requestedChallenge || store.challenge.id"
				:disabled="store.loading || store.hasPending"
				@change="
					selectChallenge(($event.target as HTMLSelectElement).value)
				"
			>
				<option
					v-for="challenge in store.workspace?.challenges"
					:key="challenge.id"
					:value="challenge.id"
				>
					{{ challenge.name }}
				</option>
			</select><small v-if="store.hasPending">انتظر حفظ تغييراتك قبل تبديل الرحلة.</small></label
		>
	</section>
	<LoadingState
		v-if="requestedChallenge"
		class="card loading-card"
		label="جارٍ تحميل الرحلة…"
		:rows="3"
	/>
	<template v-else>
		<LoadingState
			v-if="store.loading"
			class="workspace-loading"
			label="جارٍ تحديث بيانات الرحلة…"
		/>
		<CalendarCard v-if="store.challenge" />
    <JourneyHelp v-if="store.challenge" />
		<section v-else class="card empty">
			<CalendarDays :size="30" />
			<h2>لا توجد رحلة متاحة</h2>
			<p>ستظهر التحديات التي تنضم إليها هنا.</p>
		</section>
	</template>
</template>
<style scoped>
.journey-selector { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 12px; margin-block-end: var(--gap) }
.journey-selector > div { flex: 1 1 300px; display: grid; gap: 5px }
.journey-selector label { flex: 1 1 215px; max-width: 100% }
.journey-selector .muted { font-size: var(--small) }
</style>
