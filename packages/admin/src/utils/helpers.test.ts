import { describe, expect, test } from "vitest";
import helpers from "./helpers";

describe("formatUserInitials", () => {
	test("keeps a single initial when the name or username has one character", () => {
		expect(helpers.formatUserInitials({ username: "jo", firstName: "J" })).toBe(
			"J",
		);
		expect(helpers.formatUserInitials({ username: "李" })).toBe("李");
	});

	test("keeps combining marks and emoji with their first character", () => {
		expect(
			helpers.formatUserInitials({
				username: "eloise",
				firstName: "E\u0301loise",
				lastName: "Rivera",
			}),
		).toBe("E\u0301R");
		expect(helpers.formatUserInitials({ username: "👩🏽‍💻dev" })).toBe("👩🏽‍💻d");
	});
});

describe("bytesToSize", () => {
	test("steps in 1024s, or in 1000s when decimal", () => {
		expect(helpers.bytesToSize(10_000_000_000)).toBe("9.3 GB");
		expect(helpers.bytesToSize(10_000_000_000, { decimal: true })).toBe(
			"10 GB",
		);
	});
});
