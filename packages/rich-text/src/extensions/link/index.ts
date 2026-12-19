import { mergeAttributes } from "@tiptap/core";
import Link from "@tiptap/extension-link";
import { parseReferenceId } from "../utils.js";
import { isAllowedLinkHref } from "./is-allowed-link-href.js";

/** Link mark that stores either an external URL or a Lucid document identity. */
export const LucidLink = Link.extend({
	addAttributes() {
		const htmlAttributes: Record<string, unknown> = this.options.HTMLAttributes;
		return {
			...this.parent?.(),
			href: {
				default: null,
				parseHTML: (element) => {
					const href = element.getAttribute("href");
					return href && isAllowedLinkHref(href, this.options) ? href : null;
				},
			},
			class: {
				default: htmlAttributes.class,
				// oxlint-disable-next-line lucid/comments -- linkedom returns an empty string for missing attributes
				// Server DOMs such as linkedom return "" for a missing class, so check it exists first.
				parseHTML: (element) =>
					element.hasAttribute("class") ? element.getAttribute("class") : null,
			},
			kind: {
				default: "external",
				parseHTML: (element) =>
					element.getAttribute("data-lucid-link-kind") ?? "external",
				renderHTML: (attributes: Record<string, unknown>) => ({
					"data-lucid-link-kind": attributes.kind,
				}),
			},
			collectionKey: {
				default: null,
				parseHTML: (element) =>
					element.getAttribute("data-lucid-collection-key"),
				renderHTML: (attributes: Record<string, unknown>) =>
					attributes.collectionKey
						? { "data-lucid-collection-key": attributes.collectionKey }
						: {},
			},
			documentId: {
				default: null,
				parseHTML: (element) =>
					parseReferenceId(element.getAttribute("data-lucid-document-id")),
				renderHTML: (attributes) =>
					typeof attributes.documentId === "number"
						? { "data-lucid-document-id": String(attributes.documentId) }
						: {},
			},
		};
	},
	parseHTML() {
		return [
			{
				tag: "a[href]",
				getAttrs: (element) => {
					const href = element.getAttribute("href");
					return href && isAllowedLinkHref(href, this.options) ? null : false;
				},
			},
			{ tag: 'a[data-lucid-link-kind="document"]' },
		];
	},
	renderHTML({ HTMLAttributes }) {
		const attributes = mergeAttributes(
			this.options.HTMLAttributes,
			HTMLAttributes,
		) as Record<string, unknown>;
		const href = typeof attributes.href === "string" ? attributes.href : "";

		if (!href || !isAllowedLinkHref(href, this.options)) {
			delete attributes.href;
		}

		return ["a", attributes, 0];
	},
});
