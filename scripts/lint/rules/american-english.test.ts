import { RuleTester } from "oxlint/plugins-dev";
import { describe, it } from "vitest";
import americanEnglish from "./american-english.ts";

RuleTester.describe = describe;
RuleTester.it = it;

const tester = new RuleTester({
	languageOptions: { parserOptions: { lang: "tsx" } },
});

const british = (word: string, american: string) => ({
	messageId: "british",
	data: { word, american },
});

tester.run("american-english", americanEnglish, {
	valid: [
		`const color = "gray";`,
		`const analysis = promise.otherwise;`,
		`const cancellation = "canceled";`,
		`const organization = remote.data.organisation;`,
		`import { x } from "./colour-picker.js";`,
		`const label = <span>Centered and labeled</span>;`,
	],
	invalid: [
		{
			code: `const favouriteColour = 1;`,
			errors: [british("favourite", "favorite"), british("colour", "color")],
		},
		{
			code: `const status = "cancelled";`,
			errors: [british("cancelled", "canceled")],
		},
		{
			code: `const options = { organisation_id: 1 };`,
			errors: [british("organisation", "organization")],
		},
		{
			code: "const message = `Couldn't initialise it`;",
			errors: [british("initialise", "initialize")],
		},
		{
			code: `const view = <Box align="centre">Grey text</Box>;`,
			errors: [british("centre", "center"), british("grey", "gray")],
		},
		{
			code: `/** Customises the behaviour. */
export const run = 1;`,
			errors: [
				british("customises", "customizes"),
				british("behaviour", "behavior"),
			],
		},
	],
});
