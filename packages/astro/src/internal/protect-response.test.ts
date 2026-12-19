import { expect, test, vi } from "vitest";
import protectResponse from "./protect-response.js";

const host = "https://example.com";
const context = (path: string, cookie?: string) => ({
	url: new URL(path, host),
	locals: {},
	cache: { enabled: true, set: vi.fn() },
	cookies: {
		*headers() {
			if (cookie) yield cookie;
		},
	},
});

test.each(["?preview=token", "?preview=", "?preview=expired"])(
	"keeps %s private under a public route rule",
	(query) => {
		const rule = context(query);
		const response = protectResponse(
			rule,
			new Response("preview", {
				headers: {
					"Cloudflare-CDN-Cache-Control": "public, max-age=60",
					"Cache-Tag": "blog",
				},
			}),
		);
		expect(rule.cache.set).toHaveBeenCalledWith(false);
		expect(response.headers.get("cache-control")).toBe("private, no-store");
		expect(response.headers.get("cloudflare-cdn-cache-control")).toBe(
			"no-store",
		);
		expect(response.headers.has("cache-tag")).toBe(false);
	},
);

test.each([
	"/api",
	"/admin/",
	"/mcp",
	"/.well-known/oauth-protected-resource",
	"/cdn/photo",
])("leaves %s to Lucid even under a catch-all route rule", (path) => {
	const rule = context(path);
	const response = new Response("lucid");
	expect(protectResponse(rule, response)).toBe(response);
	expect(rule.cache.set).toHaveBeenCalledWith(false);
});

test("leaves public pages cacheable while private and cookie responses opt out", () => {
	const rule = context("/apiary");
	const page = new Response("page");
	expect(protectResponse(rule, page)).toBe(page);
	expect(rule.cache.set).not.toHaveBeenCalled();
	for (const headers of [
		new Headers({ "cache-control": "private" }),
		new Headers({ "set-cookie": "theme=dark" }),
	]) {
		protectResponse(rule, new Response("page", { headers }));
	}
	expect(rule.cache.set).toHaveBeenCalledTimes(2);
});

test("opts out before Astro attaches cookies to the outgoing response", () => {
	const rule = context("/profile", "theme=dark");
	protectResponse(rule, new Response("profile"));
	expect(rule.cache.set).toHaveBeenCalledWith(false);
});
