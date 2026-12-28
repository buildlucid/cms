import { describe, expect, test } from "vitest";
import { extractRichTextHeadings } from "./headings.js";
import { generateHtml } from "./server.js";
import type { RichTextJson } from "./types.js";

const heading = (text: string, level = 2): RichTextJson => ({
	type: "heading",
	attrs: { level },
	content: text ? [{ type: "text", text }] : [],
});

const doc = (...content: RichTextJson[]): RichTextJson => ({
	type: "doc",
	content,
});

describe("extractRichTextHeadings", () => {
	test("lists headings in order, nested ones included and empty ones left out", () => {
		const field = doc(
			heading("Café & crème"),
			heading(""),
			{ type: "blockquote", content: [heading("Set up", 3)] },
			heading("Set up"),
			heading("???"),
		);

		expect(
			extractRichTextHeadings(field).map(({ id, text, level }) => [
				id,
				text,
				level,
			]),
		).toEqual([
			["cafe-creme", "Café & crème", 2],
			["set-up", "Set up", 3],
			["set-up-2", "Set up", 2],
			["section", "???", 2],
		]);
		expect(extractRichTextHeadings(null)).toEqual([]);
	});

	test("reads variables, mentions and line breaks as text", () => {
		const field = doc(
			{
				type: "heading",
				attrs: { level: 2 },
				content: [
					{ type: "text", text: "Contact" },
					{ type: "hardBreak" },
					{ type: "lucidVariable", attrs: { value: "Acme" } },
				],
			},
			{
				type: "heading",
				attrs: { level: 2 },
				content: [{ type: "lucidMention", attrs: { label: "Ada" } }],
			},
		);

		expect(extractRichTextHeadings(field)).toMatchObject([
			{ id: "contact-acme", text: "Contact Acme" },
			{ id: "ada", text: "@Ada" },
		]);
	});

	test("keeps IDs unique against the ones already taken", () => {
		const taken = new Set(["main"]);
		const ids = [doc(heading("Main")), doc(heading("Main"))].flatMap((field) =>
			extractRichTextHeadings(field, { taken }).map(({ id }) => id),
		);

		expect(ids).toEqual(["main-2", "main-3"]);
	});
});

describe("generateHtml with headings", () => {
	const intro = doc(heading("Intro", 1));
	const body = doc(heading("Set up"), heading(""), heading("Set up", 3));
	const taken = new Set<string>();
	const headings = [intro, body].flatMap((field) =>
		extractRichTextHeadings(field, { taken }),
	);

	test("adds IDs from a list covering several fields", () => {
		expect(generateHtml(intro, { headings })).toBe('<h1 id="intro">Intro</h1>');
		expect(generateHtml(body, { headings })).toBe(
			'<h2 id="set-up">Set up</h2><h2></h2><h3 id="set-up-2">Set up</h3>',
		);
	});

	test("finds the right heading when rendering one node at a time", () => {
		expect(
			body.content?.map((node) => generateHtml(node, { headings })),
		).toEqual([
			'<h2 id="set-up">Set up</h2>',
			"<h2></h2>",
			'<h3 id="set-up-2">Set up</h3>',
		]);
	});

	test("uses changed IDs and levels, escaping the ID", () => {
		expect(
			generateHtml(intro, {
				headings: headings.map((entry) => ({
					...entry,
					id: `"${entry.id}"`,
					level: Math.max(2, entry.level),
				})),
			}),
		).toBe('<h2 id="&quot;intro&quot;">Intro</h2>');
	});

	test("passes the ID to heading renderers", () => {
		expect(
			generateHtml(body, {
				headings,
				renderers: {
					h2: ({ id, children, defaultHtml }) =>
						id ? `<h2><a href="#${id}">${children}</a></h2>` : defaultHtml,
				},
			}),
		).toBe(
			'<h2><a href="#set-up">Set up</a></h2><h2></h2><h3 id="set-up-2">Set up</h3>',
		);
	});
});
