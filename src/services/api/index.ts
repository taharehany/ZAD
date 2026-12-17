import type { Progress, ProgressUpdate, Reflection } from "../../types/domain";
import { batchProgress, type Receipt } from "../sync/batch";
import { expandWorkspace } from "../../utils/activities";
import { ApiError, type Adapter } from "../storage/adapter";
import { demoAdapter } from "../storage/demo";
import { appsScriptEndpoint, Bridge, type Envelope } from "./bridge";

const endpoint = import.meta.env.VITE_APPS_SCRIPT_URL as string | undefined;
const demo =
	import.meta.env.VITE_MODE === "demo" ||
	(import.meta.env.DEV &&
		import.meta.env.VITE_MODE !== "production" &&
		!endpoint);
const bridge = new Bridge(endpoint ?? "https://invalid.invalid");
const tokenKey = "zad-session";
const verifierKey = "zad-oauth-verifier";
const transportKey = "zad-session-transport";

async function directCall<T>(
	operation: string,
	payload: unknown,
	token: string | null = null,
): Promise<T> {
	const url = appsScriptEndpoint(endpoint ?? "https://invalid.invalid");
	const controller = new AbortController();
	const timeout = setTimeout(() => controller.abort(), 15000);
	let envelope: Envelope<T>;
	try {
		const response = await fetch(url, {
			method: "POST",
			credentials: "omit",
			cache: "no-store",
			headers: { "Content-Type": "text/plain;charset=UTF-8" },
			body: JSON.stringify({ operation, payload, token }),
			signal: controller.signal,
		});
		if (!response.ok)
			throw new Error("Apps Script returned HTTP " + response.status);
		envelope = (await response.json()) as Envelope<T>;
	} catch {
		throw new ApiError("NETWORK", "تعذّر الاتصال بخدمة زَاد.");
	} finally {
		clearTimeout(timeout);
	}
	if (!envelope?.success)
		throw new ApiError(
			envelope?.errorCode ?? "NETWORK",
			envelope?.error ?? "تعذّر الاتصال بخدمة زَاد.",
		);
	return envelope.data;
}

function call<T>(operation: string, payload: unknown = {}) {
	const token = sessionStorage.getItem(tokenKey);
	if (sessionStorage.getItem(transportKey) === "direct")
		return directCall<T>(operation, payload, token);
	return bridge.call<T>(operation, payload, token);
}

async function anonymousCall<T>(operation: string, payload: unknown = {}) {
	try {
		return await directCall<T>(operation, payload);
	} catch (error) {
		if (!(error instanceof ApiError) || error.code !== "NETWORK") throw error;
		return bridge.call<T>(operation, payload, null);
	}
}

async function redeemTicket(
	ticket: string,
	verifier: string | null,
	allowBridge: boolean,
) {
	let direct = true;
	const redeem = async () => {
		if (direct) {
			try {
				return await directCall<{ token: string }>("login.finish", {
					ticket,
					verifier,
				});
			} catch (error) {
				if (
					!allowBridge ||
					!(error instanceof ApiError) ||
					error.code !== "NETWORK"
				)
					throw error;
				// Ticket redemption returns the same session on an identical retry.
				direct = false;
			}
		}
		return bridge.call<{ token: string }>(
			"login.finish",
			{ ticket, verifier },
			null,
		);
	};
	let result;
	try {
		result = await redeem();
	} catch (error) {
		if (
			!(error instanceof ApiError) ||
			!["NETWORK", "BUSY"].includes(error.code)
		)
			throw error;
		result = await redeem();
	}
	if (direct) sessionStorage.setItem(transportKey, "direct");
	else sessionStorage.removeItem(transportKey);
	sessionStorage.setItem(tokenKey, result.token);
}

export async function finishGoogleLogin(code: string | null, state: string) {
	const verifier = sessionStorage.getItem(verifierKey);
	try {
		if (!code || !verifier)
			throw new ApiError(
				"AUTH",
				"أعد المحاولة في علامة التبويب التي بدأت منها.",
			);
		const { ticket } = await directCall<{ ticket: string }>(
			"login.exchange",
			{ code, state, verifier },
		);
		await redeemTicket(ticket, verifier, false);
	} finally {
		sessionStorage.removeItem(verifierKey);
	}
}

const sendProgress = (change: ProgressUpdate) => call<Progress>("progress.upsert", change);
const postProgress = batchProgress(sendProgress, async changes => {
  try {
    return await call<Receipt[]>("progress.batch", { changes });
  } catch (problem) {
    if (!(problem instanceof ApiError) || problem.code !== "NOT_FOUND") throw problem;
    // Older deployments may be serving an installed shell during a rolling update.
    return Promise.all(changes.map(async change => {
      try { return { success: true as const, data: await sendProgress(change) }; }
      catch (error) {
        if (!(error instanceof ApiError)) throw error;
        return { success: false as const, errorCode: error.code, error: error.message };
      }
    }));
  }
});

const production: Adapter = {
	demo: false,
	workspace: (challengeId) =>
		call<Parameters<typeof expandWorkspace>[0]>("workspace", { challengeId, compact: true }).then(expandWorkspace),
	async saveProgress(change) {
    const saved = await postProgress(change);
    if (saved?.challengeId !== change.challengeId || saved.date !== change.date ||
        saved.activityId !== change.activityId || saved.version !== change.expectedVersion + 1 ||
        saved.status !== change.status || saved.value !== (change.status === "na" ? 0 : change.value))
      throw new ApiError("NETWORK", "تعذّر تأكيد حفظ النشاط.");
    return saved;
  },
  async saveReflection(change) {
    const saved = await call<Reflection>("reflection.upsert", change);
    if (saved?.version !== change.expectedVersion + 1 || saved.text !== change.text)
      throw new ApiError("NETWORK", "تعذّر تأكيد حفظ التأمّل.");
    return saved;
  },
	updateProfile: (profile) => call("profile.update", profile),
	admin: () => call("admin.list"),
	administer: (action) => call("admin.mutate", action),
	aggregate: (challengeId) => call("aggregate", { challengeId }),
	registrationOpen: () => anonymousCall<boolean>("registration.status"),
	async beginLogin(invite, redirect) {
		const verifier = Array.from(
			crypto.getRandomValues(new Uint8Array(32)),
			(value) => value.toString(16).padStart(2, "0"),
		).join("");
		sessionStorage.setItem(verifierKey, verifier);
		const digest = await crypto.subtle.digest(
			"SHA-256",
			new TextEncoder().encode(verifier),
		);
		const proof = Array.from(new Uint8Array(digest), (value) =>
			value.toString(16).padStart(2, "0"),
		).join("");
		const result = await anonymousCall<{ url: string }>("login.begin", {
			invite,
			proof,
		});
		const target = new URL(result.url);
    if (target.origin !== "https://accounts.google.com" || target.pathname !== "/o/oauth2/v2/auth")
      throw new ApiError("CONFIG", "رابط تسجيل الدخول غير صالح.");
    if (redirect) redirect(target.href);
    else location.assign(target.href);
	},
	async finishLogin(ticket) {
		const verifier = sessionStorage.getItem(verifierKey);
		try {
			await redeemTicket(ticket, verifier, true);
		} finally {
			sessionStorage.removeItem(verifierKey);
		}
	},
	async logout() {
		try {
			if (sessionStorage.getItem(tokenKey)) await call("logout");
		} finally {
			clearSession();
			sessionStorage.removeItem(verifierKey);
		}
	},
};

export const adapter = demo ? demoAdapter : production;
export const hasSession = () =>
	demo || sessionAvailable();
function sessionAvailable() {
  try { return Boolean(sessionStorage.getItem(tokenKey)); }
  catch { return false; }
}
export function clearSession() {
	sessionStorage.removeItem(tokenKey);
	sessionStorage.removeItem(transportKey);
}
