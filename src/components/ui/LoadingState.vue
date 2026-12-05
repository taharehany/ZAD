<script setup lang="ts">
import { LoaderCircle } from "lucide-vue-next";

defineProps<{ label: string; rows?: number }>();
</script>

<template>
	<div class="loading-state" role="status">
		<div class="loading-label">
			<LoaderCircle
				class="loading-spinner"
				:size="17"
				aria-hidden="true"
			/>{{ label }}
		</div>
		<div v-if="rows" class="loading-skeleton" aria-hidden="true">
			<span v-for="row in rows" :key="row" />
		</div>
	</div>
</template>
