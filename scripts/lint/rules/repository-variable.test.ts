import { RuleTester } from "oxlint/plugins-dev";
import { describe, it } from "vitest";
import repositoryVariable from "./repository-variable.ts";

RuleTester.describe = describe;
RuleTester.it = it;

const tester = new RuleTester();

tester.run("repository-variable", repositoryVariable, {
	valid: [
		`const Users = new UsersRepository(context.db);
await Users.selectSingle({});`,
		`new Map().get("key");`,
	],
	invalid: [
		{
			code: `await new UsersRepository(context.db).selectSingle({});`,
			errors: [{ messageId: "chained" }],
		},
	],
});
