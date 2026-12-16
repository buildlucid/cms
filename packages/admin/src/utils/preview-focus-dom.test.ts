import { afterEach, expect, test } from "vitest";
import { revealPreviewField } from "./preview-focus-dom";

afterEach(() => {
	document.body.replaceChildren();
});

test("points out a repeater group by its title, not its repeater's label", async () => {
	document.body.innerHTML = `
		<div data-preview-focus-field>
			<h3 data-preview-focus-label>Links</h3>
			<div id="group" data-preview-focus-open="true">
				<h3 data-preview-focus-label id="title">Call to action</h3>
				<button type="button">Remove</button>
			</div>
		</div>
	`;

	await revealPreviewField({
		fieldId: "group",
		structureIds: [],
		signal: new AbortController().signal,
	});

	expect(document.querySelector(".preview-field-target-highlight")?.id).toBe(
		"title",
	);
});

test("activating a field presses its own picker, or else focuses its own input", async () => {
	document.body.innerHTML = `
		<div id="media" data-preview-focus-field>
			<button type="button" data-field-action id="pick">Select media</button>
		</div>
		<div id="title" data-preview-focus-field>
			<div data-field-label>
				<button type="button" tabindex="-1" aria-label="This field supports translations."></button>
				<label for="title-input">Title</label>
				<button type="button">Help for Title</button>
			</div>
			<div data-preview-focus-field>
				<button type="button" data-field-action>Nested picker</button>
				<input />
			</div>
			<input id="title-input" />
		</div>
	`;
	let picked = 0;
	document.getElementById("pick")?.addEventListener("click", () => {
		picked += 1;
	});

	await revealPreviewField({
		fieldId: "media",
		structureIds: [],
		signal: new AbortController().signal,
		activate: true,
	});
	await revealPreviewField({
		fieldId: "title",
		structureIds: [],
		signal: new AbortController().signal,
		activate: true,
	});

	expect(picked).toBe(1);
	expect(document.activeElement?.id).toBe("title-input");
});

test.each([
	["rich text", '<div id="control" contenteditable="true"></div>'],
	["select", '<button id="control" data-select-trigger>Choose</button>'],
])(
	"preview editing skips auxiliary buttons to focus the %s control",
	async (_, control) => {
		document.body.innerHTML = `
			<div id="field" data-preview-focus-field>
				<button type="button">Options</button>
				${control}
			</div>
		`;

		await revealPreviewField({
			fieldId: "field",
			structureIds: [],
			signal: new AbortController().signal,
			activate: true,
		});
		expect(document.activeElement?.id).toBe("control");
	},
);
