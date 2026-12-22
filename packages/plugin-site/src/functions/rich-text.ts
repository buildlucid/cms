import type { RichTextHeading, RichTextJson } from "@lucidcms/richtext";
import { generateHtml } from "@lucidcms/richtext/server";
import { type Markup, safe } from "@lucidkiln/core";
import isRecord from "../utils/is-record.js";

export type RichTextOptions = {
	/** Headings to render with their IDs and levels, from `richTextHeadings` or your own function. */
	headings?: RichTextHeading[];
};

/** Renders rich text fields or nodes as HTML; loop over `content` to render embedded bricks (`attrs.brick`) and linked documents (`attrs.document`) with templates, passing other nodes here. */
const richText = (
	node: RichTextJson | null | undefined,
	options?: RichTextOptions,
): Markup =>
	isRecord(node)
		? safe(generateHtml(node, { headings: options?.headings }))
		: safe("");

export default richText;
