import { describe, expect, test } from "vitest";
import carryQueryString from "./carry-query-string.js";

const token = "a".repeat(43);
const request = (search: string) => new URL(`https://example.com/old${search}`);

describe("carrying the query string to a redirect", () => {
	test("puts it before the target's fragment", () => {
		expect(carryQueryString("/new#section", request("?ref=1"))).toBe(
			"/new?ref=1#section",
		);
	});

	test("keeps a query string the target sets itself", () => {
		expect(carryQueryString("/new?tab=2#section", request("?ref=1"))).toBe(
			"/new?tab=2#section",
		);
	});

	test("keeps a preview on the same site, merged into the target's own query string", () => {
		const search = `?ref=1&preview=${token}&previewContext=builder`;

		expect(carryQueryString("/new#section", request(search))).toBe(
			`/new${search}#section`,
		);
		expect(
			carryQueryString(
				"https://example.com/new?tab=2&preview=other#section",
				request(search),
			),
		).toBe(
			`https://example.com/new?tab=2&preview=${token}&previewContext=builder#section`,
		);
	});

	test("never sends a preview to another site", () => {
		const search = `?ref=1&preview=${token}`;

		expect(
			carryQueryString("https://example.org/new#section", request(search)),
		).toBe("https://example.org/new?ref=1#section");
		expect(
			carryQueryString("//example.org/new", request(`?preview=${token}`)),
		).toBe("//example.org/new");
		expect(
			carryQueryString("https://example.org/new?tab=2", request(search)),
		).toBe("https://example.org/new?tab=2");
	});
});
