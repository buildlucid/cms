import type { RichTextJson } from "@lucidcms/richtext";
import { createKiln, memoryLoader } from "@lucidkiln/core";
import { describe, expect, test } from "vitest";
import propTypes from "../content/prop-types.js";
import richTextHeadings from "./rich-text-headings.js";
import richText from "./rich-text.js";

const node: RichTextJson = {
	type: "doc",
	content: [
		{
			type: "paragraph",
			content: [
				{ type: "text", text: "Hello " },
				{ type: "text", text: "world", marks: [{ type: "bold" }] },
			],
		},
		{
			type: "lucidEmbeddedBrick",
			attrs: {
				ref: "e1",
				brick: { id: 3, key: "callout", order: 0, fields: {} },
			},
		},
	],
};

describe("richText", () => {
	test("renders a field as HTML, leaving embedded bricks to templates", () => {
		expect(String(richText(node))).toBe("<p>Hello <strong>world</strong></p>");
	});

	test("renders a single node, such as one a template loop doesn't handle itself", () => {
		expect(String(richText(node.content?.[0]))).toBe(
			"<p>Hello <strong>world</strong></p>",
		);
	});

	test("renders nothing for an empty field", () => {
		expect(String(richText(null))).toBe("");
		expect(richTextHeadings(null)).toEqual([]);
	});

	test("links a template's table of contents to headings it renders in a loop", async () => {
		const heading = {
			type: "heading",
			attrs: { level: 2 },
			content: [{ type: "text", text: "Set up" }],
		};
		const kiln = createKiln({
			loader: memoryLoader({
				"page.kiln": [
					"{% set headings = richTextHeadings(body) %}",
					'{% for heading in headings %}<a href="#{{ heading.id }}">{{ heading.text }}</a>{% endfor %}',
					"{% for child in body.content %}{{ richText(child, { headings }) }}{% endfor %}",
				].join(""),
			}),
			types: propTypes,
			functions: { richText, richTextHeadings },
		});

		expect(
			await kiln.render("page.kiln", {
				body: { type: "doc", content: [heading, { ...heading }] },
			}),
		).toBe(
			'<a href="#set-up">Set up</a><a href="#set-up-2">Set up</a><h2 id="set-up">Set up</h2><h2 id="set-up-2">Set up</h2>',
		);
	});
});
