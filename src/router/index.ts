import { ref } from "vue";
import LoginPage from "../features/auth/LoginPage.vue";
import {
	createRouter,
	createWebHashHistory,
	type RouteLocationNormalized,
} from "vue-router";

export const navigationPending = ref(false);

const returnUrl = new URL(window.location.href);
const state = returnUrl.searchParams.get("state");
const code = returnUrl.searchParams.get("code");
export const googleOAuthReturn =
	state && (code || returnUrl.searchParams.has("error")) ? { code, state } : null;
if (googleOAuthReturn) {
	for (const name of ["code", "state", "scope", "authuser", "prompt", "error", "error_description", "error_uri"]) {
		returnUrl.searchParams.delete(name);
	}
	window.history.replaceState(window.history.state, "", returnUrl);
}

export const router = createRouter({
	history: createWebHashHistory(),
	scrollBehavior: (_to, _from, saved) => saved ?? { top: 0 },
	routes: [
		{
			path: "/",
			name: "home",
			component: () => import("../features/challenges/HomePage.vue"),
		},
		{
			path: "/day/:date?",
			name: "day",
			component: () => import("../features/daily-tracker/DailyPage.vue"),
		},
		{
			path: "/journey",
			name: "journey",
			component: () => import("../features/challenges/JourneyPage.vue"),
		},
		{
			path: "/statistics",
			name: "statistics",
			component: () => import("../features/statistics/StatisticsPage.vue"),
		},
		{
			path: "/companions",
			name: "companions",
			component: () =>
				import("../features/participants/ParticipantsPage.vue"),
		},
		{
			path: "/settings",
			name: "settings",
			component: () => import("../features/settings/SettingsPage.vue"),
		},
		{
			path: "/admin",
			name: "admin",
			component: () => import("../features/admin/AdminPage.vue"),
		},
		{
			path: "/auth-return",
			name: "auth-return",
			component: LoginPage,
		},
		{ path: "/:pathMatch(.*)*", redirect: "/" },
	],
});

let pendingRoute: RouteLocationNormalized | undefined;
router.beforeEach((to) => {
	pendingRoute = to;
	navigationPending.value = true;
});
function finishNavigation(to: RouteLocationNormalized) {
	if (to !== pendingRoute) return;
	pendingRoute = undefined;
	navigationPending.value = false;
}
router.afterEach(finishNavigation);
router.onError((_, to) => finishNavigation(to));
