function hex_(bytes) {
	return bytes
		.map((value) => ((value + 256) % 256).toString(16).padStart(2, "0"))
		.join("");
}
function digest_(value) {
	return hex_(
		Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, value),
	);
}
function signature_(purpose, value) {
	return hex_(
		Utilities.computeHmacSha256Signature(
			purpose + "|" + value,
			properties_().getProperty("APP_SECRET"),
		),
	);
}
function secret_(purpose, entropy = "") {
	return signature_(purpose, uuid_() + uuid_() + "|" + entropy);
}
function cache_() {
	return CacheService.getScriptCache();
}

function throttle_(key, max, seconds) {
	const cache = cache_();
	const now = Math.floor(Date.now() / 1000);
	const bucket = key + ":" + Math.floor(now / seconds);
	const count = Number(cache.get(bucket) || 0);
	assert_(count < max, "RATE_LIMIT", "محاولات كثيرة. حاول مرة أخرى لاحقًا.");
	cache.put(bucket, String(count + 1), seconds);
}

function loginBegin_(input, config) {
	invalid_(HEX_ID.test(input.proof));
	const raw = string_(input.invite || "", 100);
	const invite = raw ? signature_("invite", raw) : "";
	return locked_(() => {
		throttle_("login-start", 90, 60);
		if (invite) throttle_("invite-" + invite, 12, 600);
		const state = secret_("oauth-state", input.proof);
		const redirectUri =
			config.OAUTH_RETURN_TO_FRONTEND === "true"
				? config.FRONTEND_URL
				: config.WEB_APP_URL;
		cache_().put(
			"state-" + state,
			JSON.stringify({ invite, proof: input.proof, redirectUri }),
			600,
		);
		const parameters = {
			client_id: config.OAUTH_CLIENT_ID,
			redirect_uri: redirectUri,
			response_type: "code",
			scope: "openid email profile",
			state,
			prompt: "select_account",
			access_type: "online",
		};
		return {
			url:
				"https://accounts.google.com/o/oauth2/v2/auth?" +
				Object.entries(parameters)
					.map(([key, value]) => key + "=" + encodeURIComponent(value))
					.join("&"),
		};
	});
}

function googleIdentity_(code, config, redirectUri) {
	const exchange = UrlFetchApp.fetch("https://oauth2.googleapis.com/token", {
		method: "post",
		muteHttpExceptions: true,
		payload: {
			code,
			client_id: config.OAUTH_CLIENT_ID,
			client_secret: config.OAUTH_CLIENT_SECRET,
			redirect_uri: redirectUri,
			grant_type: "authorization_code",
		},
	});
	assert_(
		exchange.getResponseCode() === 200,
		"AUTH",
		"تعذّر التحقق من حساب Google.",
	);
	const token = JSON.parse(exchange.getContentText()).access_token;
	const response = UrlFetchApp.fetch(
		"https://openidconnect.googleapis.com/v1/userinfo",
		{
			headers: { Authorization: "Bearer " + token },
			muteHttpExceptions: true,
		},
	);
	assert_(
		response.getResponseCode() === 200,
		"AUTH",
		"تعذّر التحقق من حساب Google.",
	);
	const person = JSON.parse(response.getContentText());
	assert_(
		person.email_verified === true &&
			typeof person.sub === "string" &&
			typeof person.email === "string",
		"AUTH",
		"استخدم حساب Google ببريد إلكتروني مؤكّد.",
	);
	return {
		sub: person.sub,
		email: person.email.toLowerCase(),
		hostedDomain: Boolean(person.hd),
		name: String(person.name || "مشارك زَاد").slice(0, 70),
		avatar: /^https:\/\/[a-z0-9-]+\.googleusercontent\.com\//i.test(
			person.picture || "",
		)
			? person.picture
			: "",
		entropy: digest_(token),
	};
}

function oauthTicket_(code, state, config, redirectUri, verifier) {
	assert_(
		HEX_ID.test(state) &&
			typeof code === "string" &&
			code.length > 0 &&
			code.length <= 2048,
		"AUTH",
		"أُلغيت عملية تسجيل الدخول أو انتهت مهلتها.",
	);
	const auth = locked_(() => {
		throttle_("oauth-return", 90, 60);
		const key = "state-" + state;
		const cached = cache_().get(key);
		assert_(cached, "AUTH", "انتهت جلسة تسجيل الدخول. أعد المحاولة.");
		const attempt = JSON.parse(cached);
		assert_(
			(attempt.redirectUri || config.WEB_APP_URL) === redirectUri,
			"AUTH",
			"انتهت جلسة تسجيل الدخول. أعد المحاولة.",
		);
		if (redirectUri === config.FRONTEND_URL) {
			assert_(
				typeof verifier === "string" &&
					HEX_ID.test(verifier) &&
					digest_(verifier) === attempt.proof,
				"AUTH",
				"أكمل تسجيل الدخول في علامة التبويب التي بدأت منها.",
			);
		}
		cache_().remove(key);
		return attempt;
	});
	const identity = googleIdentity_(code, config, redirectUri);
	const ticket = secret_("oauth-ticket", identity.entropy);
	cache_().put("ticket-" + ticket, JSON.stringify({ ...auth, identity }), 180);
	return ticket;
}

function oauthReturn_(query, config) {
	const ticket = oauthTicket_(
		query.code,
		query.state,
		config,
		config.WEB_APP_URL,
	);
	return config.FRONTEND_URL + "#/auth-return?ticket=" + ticket;
}

function registrationOpen_(store, config) {
	return (
		config.OPEN_SIGNUP === "true" &&
		store.all("Users").some((user) => user.role === "admin" && user.active)
	);
}

function loginFinish_(store, input, config, now) {
	invalid_(HEX_ID.test(input.ticket) && HEX_ID.test(input.verifier));
	throttle_("login-finish", 90, 60);
	const key = "ticket-" + input.ticket;
	const raw = cache_().get(key);
	assert_(raw, "AUTH", "انتهت جلسة تسجيل الدخول. أعد المحاولة.");
	const ticket = JSON.parse(raw);
	assert_(
		digest_(input.verifier) === ticket.proof,
		"AUTH",
		"أكمل تسجيل الدخول في علامة التبويب التي بدأت منها.",
	);
	const { identity } = ticket;
	const token = signature_(
		"session-token",
		input.ticket + "|" + input.verifier,
	);
	const tokenHash = signature_("session-lookup", token);
	const existing = store
		.all("Sessions")
		.find((row) => row.tokenHash === tokenHash);
	if (existing) {
		authenticate_(store, token, now);
		return { token };
	}
	const users = store.all("Users");
	let person = users.find((row) => row.authProviderId === identity.sub);
	assert_(!person || person.active, "AUTH", "هذا الحساب معطّل.");
	const bootstrap =
		!users.length &&
		(config.BOOTSTRAP_ADMIN_SUB === identity.sub ||
			(Boolean(config.BOOTSTRAP_ADMIN_EMAIL) &&
				config.BOOTSTRAP_ADMIN_EMAIL.toLowerCase() === identity.email &&
				(identity.email.endsWith("@gmail.com") || identity.hostedDomain)));
	const timestamp = new Date(now).toISOString();
	assert_(
		person || bootstrap || ticket.invite || registrationOpen_(store, config),
		"INVITE_REQUIRED",
		"يلزم رمز دعوة صالح للتسجيل.",
	);
	if (!person) {
		const id = uuid_();
		person = {
			id,
			username: "zad-" + id,
			displayName: identity.name,
			avatar: identity.avatar,
			authProviderId: identity.sub,
			role: bootstrap ? "admin" : "participant",
			active: true,
			shareProgress: false,
			createdAt: timestamp,
		};
		store.put("Users", person);
	}
	if (ticket.invite && !bootstrap) {
		const invitation = store
			.all("Invitations")
			.find((row) => row.codeHash === ticket.invite);
		assert_(
			invitation?.active && Date.parse(invitation.expiresAt) > now,
			"INVITE_INVALID",
			"رمز الدعوة غير صالح أو انتهت مدته.",
		);
		const previous = store
			.all("ChallengeParticipants")
			.find(
				(row) =>
					row.challengeId === invitation.challengeId &&
					row.userId === person.id,
			);
		assert_(
			!previous || previous.status === "active",
			"FORBIDDEN",
			"تواصل مع مشرف الرحلة لإعادة تفعيل العضوية.",
		);
		if (!previous) {
			assert_(
				invitation.usageCount < invitation.maxUses,
				"INVITE_INVALID",
				"استُخدم رمز الدعوة العدد المسموح من المرات.",
			);
			store.put("ChallengeParticipants", {
				challengeId: invitation.challengeId,
				userId: person.id,
				joinedAt: timestamp,
				status: "active",
			});
			store.put(
				"Invitations",
				{ ...invitation, usageCount: invitation.usageCount + 1 },
				invitation,
			);
		}
	}
	// Bind a committed session to this ticket and browser proof so an ambiguous response can be retried.
	store.put("Sessions", {
		id: uuid_(),
		tokenHash,
		userId: person.id,
		active: true,
		expiresAt: new Date(now + 12 * 3600000).toISOString(),
	});
	return { token };
}

function authenticate_(store, token, now) {
	assert_(
		typeof token === "string" && HEX_ID.test(token),
		"AUTH",
		"سجّل الدخول للمتابعة.",
	);
	const hash = signature_("session-lookup", token);
	const session = store
		.all("Sessions")
		.find(
			(row) =>
				row.tokenHash === hash &&
				row.active &&
				Date.parse(row.expiresAt) > now,
		);
	const user =
		session &&
		store.all("Users").find((row) => row.id === session.userId && row.active);
	assert_(user, "AUTH", "انتهت جلسة الدخول. سجّل الدخول مجددًا.");
	return { user, session };
}
