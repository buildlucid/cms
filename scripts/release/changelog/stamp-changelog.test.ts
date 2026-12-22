import { describe, expect, test } from "vitest";
import { NO_CHANGES_NOTE } from "../constants.ts";
import stampChangelog from "./stamp-changelog.ts";

const released = "## v0.22.0\n\n### Features:\n\n- Resizes images.\n";

describe("stampChangelog", () => {
	test("gives the unreleased section its version", () => {
		const notes = "### Bug Fixes:\n\n- Fixed rotated images.\n";

		expect(
			stampChangelog(
				`# @lucidcms/sharp\n\n## Unreleased\n\n${notes}\n${released}`,
				"0.22.1",
			),
		).toBe(`# @lucidcms/sharp\n\n## v0.22.1\n\n${notes}\n${released}`);
	});

	test.each([
		["no unreleased section", `# @lucidcms/sharp\n\n${released}`],
		[
			"an empty unreleased section",
			`# @lucidcms/sharp\n\n## Unreleased\n\n${released}`,
		],
	])("adds a no changes section with %s", (_, content) => {
		expect(stampChangelog(content, "0.23.0")).toBe(
			`# @lucidcms/sharp\n\n## v0.23.0\n\n${NO_CHANGES_NOTE}\n\n${released}`,
		);
	});

	test("adds the first section to a new changelog", () => {
		expect(stampChangelog("# @lucidcms/sharp\n", "0.23.0")).toBe(
			`# @lucidcms/sharp\n\n## v0.23.0\n\n${NO_CHANGES_NOTE}\n`,
		);
	});
});
