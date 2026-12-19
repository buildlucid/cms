import { type Context, defineRule, type ESTree } from "@oxlint/plugins";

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
				"Give components a block body with section comments, ending in a `// Render` section before the returned JSX.",
			missingRender:
				"Add a `// Render` section comment above the returned JSX.",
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

			const hasRender = sourceCode
				.getCommentsInside(body)
				.some(
					(comment) =>
						comment.type === "Line" && comment.value.trim() === "Render",
				);
			if (hasRender) return;

			context.report({
				node: returned,
				messageId: "missingRender",
				fix: (fixer) =>
					fixer.insertTextBefore(returned, `${separator}\n// Render\n`),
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
