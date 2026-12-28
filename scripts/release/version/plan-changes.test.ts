import { describe, expect, test } from "vitest";
import createTestWorkspace from "../tests/create-test-workspace.ts";
import planChanges from "./plan-changes.ts";
import resolveBump from "./resolve-bump.ts";

const workspace = createTestWorkspace({
	core: { name: "@lucidcms/core", version: "0.22.2" },
	"email-templates": {
		name: "@lucidcms/email-templates",
		version: "0.22.0",
		private: true,
	},
	"plugin-s3": {
		name: "@lucidcms/s3",
		version: "0.22.0",
		peerDependencies: { "@lucidcms/core": "~0.22.0" },
	},
	"plugin-sharp": {
		name: "@lucidcms/sharp",
		version: "0.22.1",
		dependencies: { sharp: "^1.0.0" },
		peerDependencies: { "@lucidcms/core": "~0.22.0" },
	},
	"apps/playground": { dependencies: { "@lucidcms/sharp": "*" } },
	"templates/starter": { dependencies: { "@lucidcms/sharp": "~0.22.1" } },
});

describe("planChanges", () => {
	test("a minor moves every package and range, but not playgrounds", () => {
		const changes = planChanges(workspace, resolveBump(workspace, ["minor"]));

		expect(changes).toEqual([
			{ path: "packages/core/package.json", field: "version", to: "0.23.0" },
			{
				path: "packages/email-templates/package.json",
				field: "version",
				to: "0.23.0",
			},
			{
				path: "packages/plugin-s3/package.json",
				field: "version",
				to: "0.23.0",
			},
			{
				path: "packages/plugin-s3/package.json",
				field: "peerDependencies",
				dependency: "@lucidcms/core",
				to: "~0.23.0",
			},
			{
				path: "packages/plugin-sharp/package.json",
				field: "version",
				to: "0.23.0",
			},
			{
				path: "packages/plugin-sharp/package.json",
				field: "peerDependencies",
				dependency: "@lucidcms/core",
				to: "~0.23.0",
			},
			{
				path: "templates/starter/package.json",
				field: "dependencies",
				dependency: "@lucidcms/sharp",
				to: "~0.23.0",
			},
		]);
	});

	test("a patch moves only its package, which then needs the current core", () => {
		const changes = planChanges(
			workspace,
			resolveBump(workspace, ["patch", "sharp"]),
		);

		expect(changes).toEqual([
			{
				path: "packages/plugin-sharp/package.json",
				field: "version",
				to: "0.22.2",
			},
			{
				path: "packages/plugin-sharp/package.json",
				field: "peerDependencies",
				dependency: "@lucidcms/core",
				to: "~0.22.2",
			},
			{
				path: "templates/starter/package.json",
				field: "dependencies",
				dependency: "@lucidcms/sharp",
				to: "~0.22.2",
			},
		]);
	});
});
