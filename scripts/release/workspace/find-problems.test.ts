import { describe, expect, test } from "vitest";
import createTestWorkspace from "../tests/create-test-workspace.ts";
import findProblems from "./find-problems.ts";

const core = { name: "@lucidcms/core", version: "1.2.1" };
const sharp = { name: "@lucidcms/sharp", version: "1.2.3" };

describe("findProblems", () => {
	test("allows different patches on the same minor", () => {
		const workspace = createTestWorkspace({
			core: { ...core, changelog: "# Core\n\n## Unreleased\n\n- Fix.\n" },
			"plugin-sharp": {
				...sharp,
				peerDependencies: { "@lucidcms/core": "~1.2.0" },
			},
			"apps/playground": { dependencies: { "@lucidcms/core": "*" } },
		});

		expect(findProblems(workspace)).toEqual([]);
	});

	test("reports a package on another minor", () => {
		const workspace = createTestWorkspace({
			core,
			"plugin-sharp": { ...sharp, version: "1.1.0" },
		});

		expect(findProblems(workspace)).toEqual([
			"packages/plugin-sharp/package.json: version 1.1.0 should be 1.2.x, like core",
		]);
	});

	test.each([
		["allows newer minors", "^1.2.0"],
		["allows anything", "*"],
		["misses the local version", "~1.2.2"],
	])("reports a range that %s", (_, range) => {
		const workspace = createTestWorkspace({
			core,
			"plugin-sharp": {
				...sharp,
				peerDependencies: { "@lucidcms/core": range },
			},
		});

		expect(findProblems(workspace)).toEqual([
			`packages/plugin-sharp/package.json: peerDependencies has @lucidcms/core at ${range}, which should be ~1.2.1`,
		]);
	});

	test.each([
		["## v1.3.0 (unreleased)\n", 'should be "## Unreleased"'],
		["## Unreleased\n\n- One.\n\n## Unreleased\n", "should have one"],
	])("reports the changelog heading in %j", (changelog, message) => {
		const problems = findProblems(
			createTestWorkspace({ core: { ...core, changelog } }),
		);

		expect(problems).toEqual([expect.stringContaining(message)]);
	});
});
