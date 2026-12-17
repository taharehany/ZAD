<script setup lang="ts">
import { useWorkspace } from '../../stores/workspace'
import { ref, watch } from 'vue'
import { Download } from 'lucide-vue-next'
import LoadingState from '../../components/ui/LoadingState.vue'
import { adapter } from '../../services/api'
import type { Participant } from '../../types/domain'
import { arNumber } from '../../utils/dates'
import { percentage } from '../../utils/progress'

const store = useWorkspace()
const props = defineProps<{ id: string }>()
const aggregate = ref<Participant[]>([])
const reportLoading = ref(false)
const reportError = ref('')
const reportVersion = ref(0)
watch([() => props.id, reportVersion], async ([id], _, onCleanup) => {
	aggregate.value = [];
	reportError.value = "";
	reportLoading.value = Boolean(id);
	if (!reportLoading.value) return;
	let current = true;
	onCleanup(() => {
		current = false;
	});
	try {
		const rows = await adapter.aggregate(id);
		if (current) aggregate.value = rows;
	} catch (problem) {
		if (current && !store.handleAuth(problem))
			reportError.value =
				problem instanceof Error
					? problem.message
					: "تعذّر تحميل التقارير.";
	} finally {
		if (current) reportLoading.value = false;
	}
}, { immediate: true });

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
<section
				
				class="card settings-card"
			>
				<h2>الملخصات المشتركة</h2>
				<p class="muted">يعرض التقرير ملخصات من فعّلوا المشاركة. احتفظ بملف التصدير في مكان خاص.</p>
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
