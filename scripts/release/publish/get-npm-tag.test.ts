import { expect, test } from "vitest";
import getNpmTag from "./get-npm-tag.ts";

const publish = (version: string, deprecated = false) => ({
	version,
	commit: undefined,
	publishedAt: undefined,
	deprecated,
});

test.each([
	["a first version", "0.22.0", [], "latest"],
	["the newest version", "0.22.1", [publish("0.22.0")], "latest"],
	["a patch to an older line", "0.21.4", [publish("0.22.0")], "latest-0.21"],
	[
		"a version below only pre-releases and deprecated versions",
		"0.21.4",
		[publish("1.0.0-beta.0"), publish("0.22.0", true)],
		"latest",
	],
])("tags %s", (_, version, published, tag) => {
	expect(getNpmTag(version, published)).toBe(tag);
});
