import {
	type Comment,
	type Context,
	defineRule,
	type ESTree,
} from "@oxlint/plugins";
import { findBritishSpellings } from "../british-spellings.ts";

type Node = ESTree.Node;

export default defineRule({
	meta: {
		type: "suggestion",
		messages: {
			british:
				'Use American English: write "{{american}}" instead of "{{word}}". If an outside API needs this spelling, add `// oxlint-disable-next-line lucid/american-english -- <why>` above it.',
		},
		schema: [],
	},
	create(context: Context) {
		const check = (node: Node | Comment, text: string) => {
			for (const data of findBritishSpellings(text)) {
				context.report({ node, messageId: "british", data });
			}
		};

		return {
			Program() {
				for (const comment of context.sourceCode.getAllComments()) {
					check(comment, comment.value);
				}
			},
			Identifier(node) {
				const parent = node.parent;
				if (
					parent?.type === "MemberExpression" &&
					parent.property === node &&
					!parent.computed
				) {
					return;
				}
				check(node, node.name);
			},
			JSXIdentifier(node) {
				check(node, node.name);
			},
			JSXText(node) {
				check(node, node.value);
			},
			Literal(node) {
				const parent = node.parent;
				if (
					typeof node.value !== "string" ||
					parent?.type === "ImportDeclaration" ||
					parent?.type === "ExportNamedDeclaration" ||
					parent?.type === "ExportAllDeclaration" ||
					parent?.type === "ImportExpression"
				) {
					return;
				}
				check(node, node.value);
			},
			TemplateElement(node) {
				check(node, node.value.cooked ?? node.value.raw);
			},
		};
	},
});
