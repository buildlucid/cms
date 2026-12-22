import { describe, expect, test } from "vitest";
import createTestWorkspace from "../tests/create-test-workspace.ts";
import resolveBump from "./resolve-bump.ts";

const workspace = createTestWorkspace({
	core: { name: "@lucidcms/core", version: "0.22.3" },
	"plugin-s3": { name: "@lucidcms/s3", version: "0.22.0" },
	"plugin-sharp": { name: "@lucidcms/sharp", version: "0.22.1" },
});

describe("resolveBump", () => {
	test.each([
		["minor", "0.23.0"],
		["major", "1.0.0"],
		["0.30.0", "0.30.0"],
	])("%s moves every package to %s", (target, version) => {
		expect(resolveBump(workspace, [target])).toEqual({
			type: "shared",
			versions: new Map([
				["@lucidcms/core", version],
				["@lucidcms/s3", version],
				["@lucidcms/sharp", version],
			]),
		});
	});

	test("patches each named package from its own version", () => {
		expect(
			resolveBump(workspace, ["patch", "plugin-sharp", "s3", "@lucidcms/core"]),
		).toEqual({
			type: "patch",
			versions: new Map([
				["@lucidcms/sharp", "0.22.2"],
				["@lucidcms/s3", "0.22.1"],
				["@lucidcms/core", "0.22.4"],
			]),
		});
	});

	test.each([
		[["patch"], "Name the packages"],
		[["patch", "missing"], 'no published package called "missing"'],
		[["minor", "sharp"], "Only patches take package names"],
		[["0.22.4"], "can't be shared"],
		[["0.23.0-beta.0"], "can't be shared"],
		[["0.22.0"], "isn't newer"],
		[["next"], "isn't minor, major, patch"],
	])("rejects %j", (target, message) => {
		expect(() => resolveBump(workspace, target)).toThrow(message);
	});
});
