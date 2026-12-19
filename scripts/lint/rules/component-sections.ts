import {
	type Comment,
	type Context,
	defineRule,
	type ESTree,
} from "@oxlint/plugins";
import { separatorPattern } from "../section-separator.ts";

type Node = ESTree.Node;
type Fn = ESTree.ArrowFunctionExpression | ESTree.Function;

const separator = "// ----------------------------------------";

const isJsx = (node: Node | null | undefined): boolean => {
	if (!node) return false;
	if (node.type === "JSXElement" || node.type === "JSXFragment") return true;
	if (node.type === "ParenthesizedExpression") return isJsx(node.expression);
	if (node.type === "ConditionalExpression") {
		return isJsx(node.consequent) || isJsx(node.alternate);
	}
	if (node.type === "LogicalExpression") return isJsx(node.right);
	return false;
};

const isComponentName = (name: string | undefined) =>
	name !== undefined && /^[A-Z]/.test(name);

const withParentheses = (text: string, node: Node): [number, number] => {
	let start = node.start;
	let end = node.end;
	for (;;) {
		let before = start - 1;
		while (/\s/.test(text.charAt(before))) before--;
		let after = end;
		while (/\s/.test(text.charAt(after))) after++;
		if (text.charAt(before) !== "(" || text.charAt(after) !== ")") {
			return [start, end];
		}
		start = before;
		end = after + 1;
	}
};

export default defineRule({
	meta: {
		type: "suggestion",
		fixable: "code",
		messages: {
			expressionBody:
				"Give components a block body that returns its JSX under a `// ----------------------------------------` line and a `// Render` line. `npm run lint:fix` does this.",
			missingRender:
				"Add a `// ----------------------------------------` line and a `// Render` line above the returned JSX. `npm run lint:fix` does this.",
		},
		schema: [],
	},
	create(context: Context) {
		const { sourceCode } = context;

		const check = (fn: Fn) => {
			const body = fn.body;
			if (!body) return;

			if (body.type !== "BlockStatement") {
				if (!isJsx(body)) return;
				context.report({
					node: fn,
					messageId: "expressionBody",
					fix: (fixer) =>
						fixer.replaceTextRange(
							withParentheses(sourceCode.text, body),
							`{\n${separator}\n// Render\nreturn ${sourceCode.getText(body)};\n}`,
						),
				});
				return;
			}

			const returned = body.body.find(
				(statement: Node): statement is ESTree.ReturnStatement =>
					statement.type === "ReturnStatement" && isJsx(statement.argument),
			);
			if (!returned) return;

			const comments = sourceCode.getCommentsInside(body);
			const lineOf = (comment: Comment) =>
				sourceCode.getLocFromIndex(comment.start).line;
			const isBareRender = (comment: Comment) =>
				comment.type === "Line" && comment.value.trim() === "Render";
			const hasRender = comments.some((comment, index) => {
				if (comment.type !== "Line") return false;
				const label = separatorPattern.exec(comment.value)?.groups?.label;
				if (label !== undefined) return label === "Render";
				const previous = comments[index - 1];
				return (
					isBareRender(comment) &&
					previous?.type === "Line" &&
					separatorPattern.test(previous.value) &&
					lineOf(previous) + 1 === lineOf(comment)
				);
			});
			if (hasRender) return;

			const bareRender = comments.find(isBareRender);
			context.report({
				node: returned,
				messageId: "missingRender",
				fix: (fixer) =>
					bareRender
						? fixer.insertTextBeforeRange(
								[bareRender.start, bareRender.end],
								`${separator}\n`,
							)
						: fixer.insertTextBefore(returned, `${separator}\n// Render\n`),
			});
		};

		return {
			VariableDeclarator(node) {
				if (node.id.type !== "Identifier" || !isComponentName(node.id.name)) {
					return;
				}
				if (
					node.init?.type === "ArrowFunctionExpression" ||
					node.init?.type === "FunctionExpression"
				) {
					check(node.init);
				}
			},
			FunctionDeclaration(node) {
				if (isComponentName(node.id?.name)) check(node);
			},
		};
	},
});
