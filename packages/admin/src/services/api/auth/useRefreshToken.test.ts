import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { csrfSessionKey } from "./useCsrf";
import { refreshTokenReq } from "./useRefreshToken";

const fetchMock = vi.fn<typeof fetch>();
const refreshes = () =>
	fetchMock.mock.calls
		.filter(([url]) => url === "/api/v1/auth/token")
		.map(([, init]) => new Headers(init?.headers).get("Lucid-CSRF-Token"));

const answer = (statuses: number[]) =>
	fetchMock.mockImplementation(async (url) =>
		url === "/api/v1/auth/csrf"
			? Response.json({ data: { _csrf: "current" } })
			: new Response(null, { status: statuses.shift() }),
	);

beforeEach(() => {
	vi.stubGlobal("fetch", fetchMock);
	sessionStorage.setItem(csrfSessionKey, "stale");
});
afterEach(() => {
	vi.unstubAllGlobals();
	fetchMock.mockReset();
	sessionStorage.clear();
});

it("tries once more with a new CSRF token when the tab's own is out of date", async () => {
	answer([403, 204]);

	await expect(refreshTokenReq()).resolves.toBe(true);
	expect(refreshes()).toEqual(["stale", "current"]);
});

it("gives up after a second refusal, and at once when the session has ended", async () => {
	answer([403, 403]);
	await expect(refreshTokenReq()).resolves.toBe(false);
	expect(refreshes()).toHaveLength(2);

	fetchMock.mockReset();
	answer([401]);
	await expect(refreshTokenReq()).resolves.toBe(false);
	expect(refreshes()).toHaveLength(1);
});

it("waits for another tab's refresh to finish before it starts", async () => {
	let release = () => {};
	const otherTab = new Promise<void>((resolve) => {
		release = resolve;
	});
	vi.stubGlobal("isSecureContext", true);
	vi.stubGlobal("navigator", {
		locks: {
			request: async (_name: string, run: () => Promise<boolean>) => {
				await otherTab;
				return run();
			},
		},
	});
	answer([204]);

	const refreshed = refreshTokenReq();
	expect(fetchMock).not.toHaveBeenCalled();
	release();
	await expect(refreshed).resolves.toBe(true);
});
