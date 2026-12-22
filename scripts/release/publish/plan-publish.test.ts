import { describe, expect, test } from "vitest";
import createTestWorkspace from "../tests/create-test-workspace.ts";
import planPublish from "./plan-publish.ts";
import type { PublishedVersion } from "./read-registry.ts";

const { packages } = createTestWorkspace({
	core: { name: "@lucidcms/core", version: "0.22.0" },
	"plugin-s3": { name: "@lucidcms/s3", version: "0.22.0" },
	"plugin-sharp": { name: "@lucidcms/sharp", version: "0.22.1" },
});

const published = (
	version: string,
	commit: string,
	publishedAt: string,
): PublishedVersion => ({ version, commit, publishedAt, deprecated: false });

const finishedRegistry = new Map([
	["@lucidcms/core", [published("0.22.0", "older", "2027-01-01T10:00:00Z")]],
	["@lucidcms/s3", [published("0.22.0", "newer", "2027-01-01T11:00:00Z")]],
	["@lucidcms/sharp", [published("0.22.1", "patch", "2027-01-02T10:00:00Z")]],
]);

const summarize = (plans: ReturnType<typeof planPublish>) =>
	plans.map(({ release, unpublished, ...plan }) => ({
		tag: release.tag,
		unpublished: unpublished.map((item) => item.name),
		...plan,
	}));

describe("planPublish", () => {
	test("plans one shared release and one for each patched package", () => {
		const plans = planPublish({
			packages,
			registry: new Map(),
			refs: new Set(),
			head: "head",
		});

		expect(summarize(plans)).toEqual([
			{
				tag: "v0.22.0",
				unpublished: ["@lucidcms/core", "@lucidcms/s3"],
				commit: "head",
				createRelease: true,
				createBranch: true,
			},
			{
				tag: "@lucidcms/sharp@0.22.1",
				unpublished: ["@lucidcms/sharp"],
				commit: "head",
				createRelease: true,
				createBranch: false,
			},
		]);
	});

	test("carries on after a failure, tagging the commit npm was last published from", () => {
		const plans = planPublish({
			packages,
			registry: finishedRegistry,
			refs: new Set(["refs/tags/@lucidcms/sharp@0.22.1"]),
			head: "head",
		});

		expect(summarize(plans)).toEqual([
			{
				tag: "v0.22.0",
				unpublished: [],
				commit: "newer",
				createRelease: true,
				createBranch: true,
			},
		]);
	});

	test("has nothing left once npm and GitHub have everything", () => {
		const plans = planPublish({
			packages,
			registry: finishedRegistry,
			refs: new Set([
				"refs/heads/release/0.22",
				"refs/tags/v0.22.0",
				"refs/tags/@lucidcms/sharp@0.22.1",
			]),
			head: "head",
		});

		expect(plans).toEqual([]);
	});
});
