import { describe, expect, test } from "vitest";
import { NO_CHANGES_NOTE } from "../constants.ts";
import getReleases from "../publish/get-releases.ts";
import createTestWorkspace from "../tests/create-test-workspace.ts";
import buildReleaseNotes from "./build-release-notes.ts";

const { packages } = createTestWorkspace({
	"client-package": {
		name: "@lucidcms/client",
		version: "0.22.0",
		changelog: `# @lucidcms/client\n\n## v0.22.0\n\n${NO_CHANGES_NOTE}\n`,
	},
	astro: {
		name: "@lucidcms/astro",
		version: "0.22.0",
		changelog:
			"# @lucidcms/astro\n\n## v0.22.0\n\n### Features:\n\n- Astro feature.\n\n## v0.21.0\n\n- Old.\n",
	},
	core: {
		name: "@lucidcms/core",
		version: "0.22.0",
		changelog:
			"# @lucidcms/core\n\n## v0.22.0\n\n### Features:\n\n- Core feature.\n",
	},
	"plugin-sharp": {
		name: "@lucidcms/sharp",
		version: "0.22.1",
		changelog:
			"# @lucidcms/sharp\n\n## v0.22.1\n\n### Bug Fixes:\n\n- Sharp fix.\n\n## v0.22.0\n\n- Old.\n",
	},
});

describe("buildReleaseNotes", () => {
	test("joins a shared release's changelogs, core first, without unchanged packages", () => {
		const [shared] = getReleases(packages);

		expect(shared?.tag).toBe("v0.22.0");
		expect(buildReleaseNotes(shared!)).toBe(
			"## `@lucidcms/core`\n\n### Features:\n\n- Core feature.\n\n" +
				"## `@lucidcms/astro`\n\n### Features:\n\n- Astro feature.\n",
		);
	});

	test("uses only the patched package's notes", () => {
		const patch = getReleases(packages).at(1);

		expect(patch?.tag).toBe("@lucidcms/sharp@0.22.1");
		expect(buildReleaseNotes(patch!)).toBe("### Bug Fixes:\n\n- Sharp fix.\n");
	});
});
