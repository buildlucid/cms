import { type Context, defineRule } from "@oxlint/plugins";

export default defineRule({
	meta: {
		type: "suggestion",
		messages: {
			chained:
				"Assign the repository to a variable first, like `const Users = new UsersRepository(context.db);`, then call it.",
		},
		schema: [],
	},
	create(context: Context) {
		return {
			MemberExpression(node) {
				const object = node.object;
				if (
					object.type === "NewExpression" &&
					object.callee.type === "Identifier" &&
					object.callee.name.endsWith("Repository")
				) {
					context.report({ node, messageId: "chained" });
				}
			},
		};
	},
});
