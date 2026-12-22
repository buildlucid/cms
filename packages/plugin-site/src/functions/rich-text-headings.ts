import {
	extractRichTextHeadings,
	type RichTextHeading,
	type RichTextJson,
} from "@lucidcms/richtext";

/** Lists a rich text field's headings as `{ id, text, level }`, for a table of contents and `richText`'s `headings`. */
const richTextHeadings = (
	node: RichTextJson | null | undefined,
): RichTextHeading[] => extractRichTextHeadings(node ?? null);

export default richTextHeadings;
