import {
	type Comment,
	type Context,
	defineRule,
	type ESTree,
} from "@oxlint/plugins";

type Node = ESTree.Node;
type Locals = Map<string, Node>;

const directivePatterns = [
	/^\s*(?:oxlint|eslint)-(?:disable|enable)/,
	/^\s*@ts-(?:expect-error|ignore|nocheck|check)\b/,
	/^\/\s*<reference\b/,
	/^\s*@vitest-environment\b/,
	/^\s*@vite-ignore\s*$/,
	/^\s*[#@]__(?:PURE|NO_SIDE_EFFECTS)__\s*$/,
	/^\s*@jsxImportSource\b/,
	/^\s*@refresh\b/,
	/^\s*fallow-ignore/,
	/^\s*(?:v8|c8|istanbul) ignore\b/,
];
const lintDisablePattern = /^\s*(?:oxlint|eslint)-disable/;
const reasonPattern = / -- \S/;
const urlPattern = /https?:\/\//;
const separatorPattern = /^\s*-{3,}(?:\s+(?<label>\S.*?))?\s*$/;
const labelWordLimit = 4;

const memberTypes = new Set([
	"TSPropertySignature",
	"TSMethodSignature",
	"TSIndexSignature",
	"TSCallSignatureDeclaration",
	"TSConstructSignatureDeclaration",
	"PropertyDefinition",
	"MethodDefinition",
	"AccessorProperty",
	"TSAbstractPropertyDefinition",
	"TSAbstractMethodDefinition",
	"TSAbstractAccessorProperty",
	"TSEnumMember",
	"Property",
]);
const functionTypes = new Set([
	"FunctionDeclaration",
	"FunctionExpression",
	"ArrowFunctionExpression",
]);

const isNode = (value: unknown): value is Node =>
	typeof value === "object" &&
	value !== null &&
	"type" in value &&
	typeof value.type === "string";

const isJsDoc = (comment: Comment) =>
	comment.type === "Block" && comment.value.startsWith("*");

const isDirective = (comment: Comment) =>
	directivePatterns.some((pattern) => pattern.test(comment.value));

const isLabel = (text: string) => {
	const words = text.split(/\s+/).filter((word) => /\p{L}/u.test(word));
	return (
		words.length > 0 && words.length <= labelWordLimit && !text.endsWith(".")
	);
};

const isSeparator = (comment: Comment) => {
	const match = separatorPattern.exec(comment.value);
	if (!match) return false;
	const label = match.groups?.label;
	return label === undefined || isLabel(label);
};

const isPrivateMember = (node: Node) =>
	("accessibility" in node && node.accessibility === "private") ||
	("key" in node && isNode(node.key) && node.key.type === "PrivateIdentifier");

const isAmbientModule = (node: Node) =>
	node.type === "TSModuleDeclaration" && (node.declare || node.global);

const isPropertyName = (parent: Node, child: Node) =>
	("key" in parent &&
		parent.key === child &&
		!("computed" in parent && parent.computed)) ||
	(parent.type === "MemberExpression" &&
		parent.property === child &&
		!parent.computed) ||
	(parent.type === "TSQualifiedName" && parent.right === child);

const patternNames = (node: Node | null): string[] => {
	if (!node) return [];
	if (node.type === "Identifier") return [node.name];
	if (node.type === "ArrayPattern") return node.elements.flatMap(patternNames);
	if (node.type === "ObjectPattern") {
		return node.properties.flatMap((property) =>
			patternNames(property.type === "RestElement" ? property : property.value),
		);
	}
	if (node.type === "RestElement") return patternNames(node.argument);
	if (node.type === "AssignmentPattern") return patternNames(node.left);
	return [];
};

const declaredNames = (node: Node): string[] => {
	if (node.type === "VariableDeclaration") {
		return node.declarations.flatMap((declarator) =>
			patternNames(declarator.id),
		);
	}
	if ("id" in node && isNode(node.id) && node.id.type === "Identifier") {
		return [node.id.name];
	}
	return [];
};

const unwrapExpression = (node: Node): Node =>
	node.type === "TSAsExpression" ||
	node.type === "TSSatisfiesExpression" ||
	node.type === "ParenthesizedExpression"
		? unwrapExpression(node.expression)
		: node;

const ownNodes = (node: Node): Node[] => {
	const nodes: Node[] = [];
	for (const [key, value] of Object.entries(node)) {
		if (key === "parent") continue;
		if (Array.isArray(value)) {
			nodes.push(...value.filter(isNode));
		} else if (isNode(value)) {
			nodes.push(value);
		}
	}
	return nodes;
};

const returnedShape = (node: Node): Node[] => {
	const value = unwrapExpression(node);
	if (value.type === "ObjectExpression" || value.type === "Identifier") {
		return [value];
	}
	if (value.type === "CallExpression" && value.typeArguments) {
		return [value.typeArguments];
	}
	return [];
};

const returnedValues = (node: Node): Node[] => {
	if (node.type === "ReturnStatement") {
		return node.argument ? returnedShape(node.argument) : [];
	}
	if (functionTypes.has(node.type)) return [];
	return ownNodes(node).flatMap(returnedValues);
};

const functionBody = (node: Node) => {
	if (node.type === "ArrowFunctionExpression") return node.body;
	if (
		node.type === "FunctionDeclaration" ||
		node.type === "FunctionExpression"
	) {
		return node.body ?? undefined;
	}
	return undefined;
};

const childNodes = (node: Node): Node[] => {
	const body = functionBody(node);
	if (!body) return ownNodes(node);
	const signature = ownNodes(node).filter((child) => child !== body);
	if (body.type === "BlockStatement") {
		return [...signature, ...ownNodes(body).flatMap(returnedValues)];
	}
	return [...signature, ...returnedShape(body)];
};

const functionLocals = (node: Node): Locals | undefined => {
	const body = functionBody(node);
	if (body?.type !== "BlockStatement") return undefined;
	const locals: Locals = new Map();
	for (const statement of body.body) {
		if (statement.type === "VariableDeclaration") {
			for (const declarator of statement.declarations) {
				for (const name of patternNames(declarator.id)) {
					locals.set(name, declarator);
				}
			}
		} else if (statement.type === "FunctionDeclaration" && statement.id) {
			locals.set(statement.id.name, statement);
		}
	}
	return locals;
};

/**
 * Keeps comments out of the code base. Allows JSDoc on exported declarations,
 * anything they reference and the objects they return, plus comments with a
 * link, section separators and tool directives. Lint disables need a `-- reason`.
 */
export default defineRule({
	meta: {
		type: "suggestion",
		messages: {
			comment:
				"Delete this comment and let the code explain itself. Comments stay only for external links, section separators and tool directives. If it is crucial, add `// oxlint-disable-next-line lucid/comments -- <why>` above it.",
			internalJsDoc:
				"Delete this JSDoc. JSDoc stays only on exported declarations and their members.",
			missingReason: "Add a reason to this directive after ` -- `.",
		},
		schema: [],
	},
	create(context: Context) {
		const { sourceCode } = context;
		const allowedJsDoc = new Set<number>();
		const exportedNames = new Set<string>();
		const visited = new Set<Node>();
		const allowAll = context.filename.endsWith(".d.ts");

		const allowJsDocBefore = (node: Node) => {
			const comment = sourceCode.getCommentsBefore(node).at(-1);
			if (comment && isJsDoc(comment)) allowedJsDoc.add(comment.start);
		};

		const allowInside = (node: Node) => {
			for (const comment of sourceCode.getCommentsInside(node)) {
				if (isJsDoc(comment)) allowedJsDoc.add(comment.start);
			}
		};

		const visit = (node: Node, locals: Locals | undefined) => {
			if (visited.has(node)) return;
			visited.add(node);

			if (isAmbientModule(node)) {
				allowInside(node);
				return;
			}
			if (node.type === "Identifier") {
				const local = locals?.get(node.name);
				if (local) {
					visit(local, locals);
				} else {
					exportedNames.add(node.name);
				}
			}
			if (memberTypes.has(node.type)) {
				if (isPrivateMember(node)) return;
				allowJsDocBefore(node);
			}

			const innerLocals = functionLocals(node) ?? locals;
			for (const child of childNodes(node)) {
				if (isPropertyName(node, child)) continue;
				visit(child, innerLocals);
			}
		};

		const allowExported = (node: Node) => {
			allowJsDocBefore(node);
			visit(node, undefined);
		};

		const isOwnLine = (comment: Comment) => {
			const lineStart =
				sourceCode.text.lastIndexOf("\n", comment.start - 1) + 1;
			return sourceCode.text.slice(lineStart, comment.start).trim() === "";
		};

		const lineOf = (offset: number) => sourceCode.getLocFromIndex(offset).line;

		const report = (
			first: Comment,
			last: Comment,
			messageId: "comment" | "internalJsDoc" | "missingReason",
		) => {
			context.report({
				messageId,
				loc: {
					start: sourceCode.getLocFromIndex(first.start),
					end: sourceCode.getLocFromIndex(last.end),
				},
			});
		};

		const continuesGroup = (previous: Comment, next: Comment | undefined) =>
			next !== undefined &&
			next.type === "Line" &&
			isOwnLine(previous) &&
			isOwnLine(next) &&
			lineOf(next.start) === lineOf(previous.start) + 1 &&
			!isDirective(next) &&
			!isSeparator(next);

		const checkComments = () => {
			const comments = sourceCode
				.getAllComments()
				.filter((comment) => comment.type !== "Shebang");

			let index = 0;
			while (index < comments.length) {
				const comment = comments.at(index);
				if (comment === undefined) break;
				index++;

				if (isDirective(comment)) {
					if (
						lintDisablePattern.test(comment.value) &&
						!reasonPattern.test(comment.value)
					) {
						report(comment, comment, "missingReason");
					}
					continue;
				}

				if (comment.type === "Block") {
					if (urlPattern.test(comment.value) || isSeparator(comment)) continue;
					if (isJsDoc(comment)) {
						if (!allowAll && !allowedJsDoc.has(comment.start)) {
							report(comment, comment, "internalJsDoc");
						}
						continue;
					}
					report(comment, comment, "comment");
					continue;
				}

				if (isSeparator(comment)) {
					const label = comments.at(index);
					if (
						!separatorPattern.exec(comment.value)?.groups?.label &&
						continuesGroup(comment, label) &&
						label !== undefined &&
						isLabel(label.value.trim())
					) {
						index++;
					}
					continue;
				}

				let last = comment;
				let hasUrl = urlPattern.test(comment.value);
				while (continuesGroup(last, comments[index])) {
					const next = comments.at(index);
					if (next === undefined) break;
					hasUrl ||= urlPattern.test(next.value);
					last = next;
					index++;
				}
				if (!hasUrl) report(comment, last, "comment");
			}
		};

		return {
			ExportNamedDeclaration(node) {
				allowJsDocBefore(node);
				if (node.declaration) visit(node.declaration, undefined);
				for (const specifier of node.specifiers) {
					if (specifier.local.type === "Identifier") {
						exportedNames.add(specifier.local.name);
					}
				}
			},
			ExportDefaultDeclaration(node) {
				allowJsDocBefore(node);
				visit(node.declaration, undefined);
			},
			TSExportAssignment(node) {
				visit(node.expression, undefined);
			},
			"Program:exit"(program) {
				const allowedStatements = new Set<Node>();
				let changed = true;
				while (changed) {
					changed = false;
					for (const statement of program.body) {
						if (allowedStatements.has(statement)) continue;
						if (
							isAmbientModule(statement) ||
							declaredNames(statement).some((name) => exportedNames.has(name))
						) {
							allowedStatements.add(statement);
							allowExported(statement);
							changed = true;
						}
					}
				}
				checkComments();
			},
		};
	},
});
