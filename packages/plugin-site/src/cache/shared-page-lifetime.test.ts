import { expect, test } from "vitest";
import sharedPageLifetime from "./shared-page-lifetime.js";

test("takes the explicit public shared lifetime independently of browser caching", () => {
	expect(
		sharedPageLifetime("Public, max-age=0, S-MAXAGE=120, must-revalidate"),
	).toBe(120);
	expect(
		sharedPageLifetime(
			"public, s-maxage=60, stale-while-revalidate=300, stale-if-error=600",
		),
	).toBe(60);
});

test.each([
	"public, max-age=60",
	"s-maxage=60",
	"private, public, s-maxage=60",
	"public, s-maxage=60, no-store",
	"public, no-cache, s-maxage=60",
	"public, s-maxage=60, s-maxage=30",
	"public, s-maxage=0",
	"public, s-maxage=60s",
	'public, s-maxage=60, extension="value"',
])("keeps %s out of the shared cache", (policy) => {
	expect(sharedPageLifetime(policy)).toBeUndefined();
});
