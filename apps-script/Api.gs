const MUTATIONS = new Set([
	"login.finish",
	"logout",
	"progress.upsert",
	"progress.batch",
	"reflection.upsert",
	"profile.update",
	"admin.mutate",
]);

function envelope_(data, problem) {
	return {
		success: !problem,
		data: problem ? null : (data ?? null),
		error: problem
			? problem.code
				? problem.message
				: "تعذّر تنفيذ الطلب."
			: null,
		errorCode: problem ? problem.code || "INTERNAL" : null,
		serverTime: new Date().toISOString(),
	};
}

function rpc(request) {
	try {
		assert_(
			request &&
				typeof request.operation === "string" &&
				JSON.stringify(request).length < 14000,
			"INVALID",
			"الطلب غير صالح.",
		);
		const config = settings_();
		const operation = request.operation;
		const input = request.payload || {};
		if (operation === "login.begin")
			return envelope_(loginBegin_(input, config));
		if (operation === "login.exchange") {
			return envelope_({
				ticket: oauthTicket_(
					input.code,
					input.state,
					config,
					config.FRONTEND_URL,
					input.verifier,
				),
			});
		}
		const execute = () => {
			const now = Date.now();
			const store = new SheetStore(config.SPREADSHEET_ID, !MUTATIONS.has(operation));
			const result = dispatch_(
				store,
				operation,
				input,
				request.token,
				config,
				now,
			);
			// Revalidate each staged day immediately before commit. Replayed receipts stage no writes.
			if (store.writeDays.size) {
				const user = authenticate_(store, request.token, Date.now()).user;
				for (const [id, date] of store.writeDays)
					editable_(store, user, id, date, Date.now());
			}
			store.commit();
			return result;
		};
		return envelope_(MUTATIONS.has(operation) ? locked_(execute) : execute());
	} catch (problem) {
		if (!problem.code)
			console.error("ZAD RPC failure: " + (problem.name || "Error"));
		return envelope_(null, problem);
	}
}

function dispatch_(store, operation, input, token, config, now) {
	if (operation === "login.finish")
		return loginFinish_(store, input, config, now);
	if (operation === "registration.status")
		return registrationOpen_(store, config);
	const { user, session } = authenticate_(store, token, now);
	if (operation.startsWith("admin."))
		assert_(user.role === "admin", "FORBIDDEN", "هذه الصفحة للمشرفين فقط.");
	switch (operation) {
		case "logout":
			store.put("Sessions", { ...session, active: false }, session);
			return {};
		case "session":
		case "me":
			return publicUser_(user);
		case "workspace":
			return workspace_(store, user, input.challengeId, now, input.compact === true);
		case "challenge.active": {
			return workspace_(store, user, input.challengeId, now, false, true);
		}
		case "day": {
			const challenge = challenge_(store, input.challengeId);
			membership_(store, user, challenge.id);
			return (
				ownDays_(store, user, challenge).find(
					(day) => day.date === validDate_(input.date),
				) ?? null
			);
		}
		case "statistics": {
			const challenge = challenge_(store, input.challengeId);
			membership_(store, user, challenge.id);
			return personalStats_(
				ownDays_(store, user, challenge),
				dateKey_(now, challenge.timezone),
			);
		}
		case "clock": {
			const challenge = challenge_(store, input.challengeId);
			membership_(store, user, challenge.id);
			return clock_(challenge, now);
		}
		case "progress.batch":
			return batchProgress_(store, user, input.changes, now);
		case "progress.upsert":
			return upsert_(store, user, input, now);
		case "reflection.upsert":
			return upsert_(store, user, input, now, true);
		case "profile.update": {
			if (input.expectedShareProgress !== undefined)
				assert_(bool_(input.expectedShareProgress) === user.shareProgress, "CONFLICT",
					"تغيّر إعداد المشاركة في جلسة أخرى. راجع اختيارك قبل الحفظ.");
			const row = {
				...user,
				displayName: string_(input.displayName, 70, 2),
				shareProgress: bool_(input.shareProgress),
			};
			store.put("Users", row, user);
			return publicUser_(row);
		}
		case "aggregate": {
			const challenge = challenge_(store, input.challengeId);
			membership_(store, user, challenge.id, true);
			const templates = templateDays_(
				challenge,
				store
					.all("ActivityTemplates")
					.filter((row) => row.challengeId === challenge.id),
			);
			const progress = store
				.all("DailyProgress")
				.filter((row) => row.challengeId === challenge.id);
			return aggregate_(
				store,
				challenge,
				user,
				templates,
				progress,
				dateKey_(now, challenge.timezone),
			);
		}
		case "admin.list":
			return adminData_(store, now);
		case "admin.mutate":
			return mutateAdmin_(store, user, input, now);
		default:
			assert_(false, "NOT_FOUND", "العملية غير موجودة.");
	}
}

function doGet(event) {
	const query = event.parameter || {};
	try {
		const config = settings_();
		if (query.bridge) {
			const origin = config.FRONTEND_URL.match(/^https:\/\/[^/]+/)[0];
			assert_(
				UUID_PATTERN.test(query.bridge) && query.origin === origin,
				"FORBIDDEN",
				"مصدر الاتصال غير مسموح.",
			);
			const page = HtmlService.createTemplateFromFile("Bridge");
			page.nonce = query.bridge;
			page.origin = origin;
			return page
				.evaluate()
				.setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
		}
		if (query.code || query.error || query.state) {
			const page = HtmlService.createTemplateFromFile("Return");
			page.url = config.FRONTEND_URL;
			page.message = "";
			try {
				page.url = oauthReturn_(query, config);
			} catch (error) {
				page.message = error.code ? error.message : "تعذّر تسجيل الدخول.";
			}
			return page
				.evaluate()
				.setTitle("زَاد | تسجيل الدخول")
				.addMetaTag("viewport", "width=device-width, initial-scale=1");
		}
		return json_(envelope_({ service: "zad", transport: "html-service" }));
	} catch (error) {
		return json_(envelope_(null, error));
	}
}

function doPost(event) {
	try {
		invalid_(typeof event.postData?.contents === "string" && event.postData.contents.length < 14000);
		return json_(rpc(JSON.parse(event.postData.contents)));
	} catch (_) {
		return json_(
			envelope_(null, { code: "INVALID", message: "الطلب غير صالح." }),
		);
	}
}
function json_(data) {
	return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(
		ContentService.MimeType.JSON,
	);
}
