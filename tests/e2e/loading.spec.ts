import { expect, test } from "@playwright/test";

test("admin reads show loading before rendering results or a retryable error", async ({
	page,
}) => {
	await page.goto("/");
	await expect(
		page.getByRole("heading", { name: /السلام عليكم/ }),
	).toBeVisible();
	await page.evaluate(async () => {
		const modulePath = "/src/services/api/index.ts";
		const { adapter } = (await import(
			modulePath
		)) as typeof import("../../src/services/api");
		const wait = (event: string) =>
			new Promise<void>((resolve) => {
				window.addEventListener(event, () => resolve(), { once: true });
			});
		const admin = adapter.admin.bind(adapter);
		adapter.admin = async () => {
			await wait("release-admin");
			return admin();
		};
		const aggregate = adapter.aggregate.bind(adapter);
		let reports = 0;
		adapter.aggregate = async (id) => {
			await wait("release-report");
			if (reports++ === 0) throw new Error("تعذّر تحميل التقرير.");
			return aggregate(id);
		};
	});
	const release = (event: string) =>
		page.evaluate((name) => window.dispatchEvent(new Event(name)), event);
	let openAdmin = () => {};
	const routeGate = new Promise<void>((resolve) => {
		openAdmin = resolve;
	});
	await page.route(
		(url) => url.pathname === "/src/features/admin/AdminPage.vue",
		async (route) => {
			await routeGate;
			await route.continue();
		},
	);

	await page.evaluate(() => {
		location.hash = "#/admin";
	});
	try {
		await expect(
			page.getByText("جارٍ فتح الصفحة…", { exact: true }),
		).toBeVisible();
	} finally {
		openAdmin();
	}
	await expect(
		page.getByText("جارٍ تحميل بيانات الإدارة…", { exact: true }),
	).toBeVisible();
	await expect(page.getByRole("button", { name: "حفظ التحدي" })).toHaveCount(
		0,
	);
	await release("release-admin");
	await page.getByRole("button", { name: "التقارير", exact: true }).click();
	await expect(
		page.getByText("جارٍ تحميل التقارير…", { exact: true }),
	).toBeVisible();
	await expect(page.getByText("لا توجد ملخصات متاحة للمشاركة.")).toHaveCount(
		0,
	);
	await release("release-report");
	await expect(page.getByRole("alert")).toContainText("تعذّر تحميل التقرير.");
	await page
		.getByRole("button", { name: "إعادة المحاولة", exact: true })
		.click();
	await expect(
		page.getByText("جارٍ تحميل التقارير…", { exact: true }),
	).toBeVisible();
	await release("release-report");
	await expect(page.getByRole("button", { name: "تصدير CSV" })).toBeEnabled();
	await expect(
		page.getByText("جارٍ تحميل التقارير…", { exact: true }),
	).toHaveCount(0);
});
