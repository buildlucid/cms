import { afterEach, expect, test, vi } from "vitest";

afterEach(() => {
	vi.unstubAllGlobals();
	vi.resetModules();
});

const translations = () =>
	Response.json({
		data: {
			locale: "en",
			defaultLocale: "en",
			direction: "ltr",
			locales: [],
			translations: {},
		},
	});

test("shares the initial translation request with the authenticated shell", async () => {
	const { initAdminTranslations } = await import("./index");
	const fetch = vi.fn().mockResolvedValueOnce(translations());
	vi.stubGlobal("fetch", fetch);

	const app = initAdminTranslations();
	const shell = initAdminTranslations();
	expect(await Promise.all([app, shell])).toEqual([true, true]);
	expect(fetch).toHaveBeenCalledOnce();
});

test("retries translations when the session was still refreshing", async () => {
	const { initAdminTranslations } = await import("./index");
	const fetch = vi
		.fn()
		.mockResolvedValueOnce(new Response(null, { status: 401 }))
		.mockResolvedValueOnce(translations());
	vi.stubGlobal("fetch", fetch);

	const app = initAdminTranslations();
	const shell = initAdminTranslations();
	expect(await Promise.all([app, shell])).toEqual([false, true]);
	expect(fetch).toHaveBeenCalledTimes(2);
});
