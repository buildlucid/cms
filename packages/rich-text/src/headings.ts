import {
	type RichTextHeading,
	type RichTextJson,
	richTextNodeNames,
} from "./types.js";

/** Lists a rich text value's heading nodes in the order they render. */
export const findHeadingNodes = (node: RichTextJson): RichTextJson[] =>
	node.type === "heading"
		? [node]
		: (node.content ?? []).flatMap(findHeadingNodes);

/** Reads a heading node's level, or 1 when it has none. */
export const getHeadingLevel = (attrs: RichTextJson["attrs"]): number =>
	typeof attrs?.level === "number" ? attrs.level : 1;

const toText = (node: RichTextJson): string => {
	if (node.type === "hardBreak") return " ";
	if (node.type === richTextNodeNames.variable) {
		return String(node.attrs?.value ?? "");
	}
	return node.text ?? (node.content ?? []).map(toText).join("");
};

const toSlug = (text: string) =>
	text
		.normalize("NFKD")
		.replace(/\p{Mark}/gu, "")
		.toLowerCase()
		.replace(/[^\p{Letter}\p{Number}]+/gu, "-")
		.replace(/^-|-$/g, "") || "section";

const toUniqueId = (slug: string, taken: Set<string>) => {
	let id = slug;
	for (let count = 2; taken.has(id); count++) id = `${slug}-${count}`;
	taken.add(id);
	return id;
};

/**
 * Lists the headings in a rich text field, each with an ID made from its text. Empty headings are left out.
 * Use the list for a table of contents, and pass it to `generateHtml` as `headings` to add the IDs to the HTML.
 *
 * Pass `taken` with IDs the page already uses. New IDs avoid them and are added to it, so share one set between
 * fields on the same page.
 *
 * @example
 * ```ts
 * const taken = new Set(["main"]);
 * const headings = [intro, body].flatMap((field) =>
 *   extractRichTextHeadings(field, { taken }),
 * );
 * const html = generateHtml(body, { headings });
 * ```
 */
export const extractRichTextHeadings = (
	json: RichTextJson | null,
	options?: { taken?: Set<string> },
): RichTextHeading[] => {
	if (!json) return [];
	const taken = options?.taken ?? new Set<string>();

	return findHeadingNodes(json).flatMap((node) => {
		const text = toText(node).replace(/\s+/g, " ").trim();
		if (!text) return [];
		return {
			id: toUniqueId(toSlug(text), taken),
			text,
			level: getHeadingLevel(node.attrs),
			node,
		};
	});
};
