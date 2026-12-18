import {
	describe,
	expect,
	requires,
	type Session,
	test,
} from "#harness/vitest";

const SETUP_LINK = /https?:\/\/\S+\/admin\/setup\?token=[a-f0-9]+/;

/** The setup link a command printed, if any. */
const findSetupLink = (output: string) => output.match(SETUP_LINK)?.[0];

/** Creates the first admin with the token from `link`, or with no token at all. */
const createFirstAdmin = (session: Session, link?: string) =>
	session.request<{ message?: string }>({
		method: "POST",
		path: "/api/v1/auth/setup",
		body: {
			email: "first@harness.test",
			username: "first",
			password: "First-admin-password-1!",
			passwordConfirmation: "First-admin-password-1!",
			token: link ? new URL(link).searchParams.get("token") : undefined,
		},
	});

describe("the first admin's setup link", { timeout: 120_000 }, () => {
	requires("mode:host");

	test("servers keep an unexpired link, and only the newest link creates the first admin, once", async ({
		migrations,
	}) => {
		const database = await migrations.database();

		//* without a terminal, migrating makes no link, so it can't log one or replace a live one
		const migrated = await database.cli(null, "migrate", "--yes");
		expect(migrated.code, migrated.output).toBe(0);
		expect(findSetupLink(migrated.output)).toBeUndefined();

		await database.serve(null, async (server) => {
			//* another server that starts keeps the link the first one made
			const keptLink = await database.serve(
				null,
				async (other) => other.setupLink,
			);
			expect(keptLink).toBeUndefined();

			const printed = await database.cli(null, "users:setup-link");
			expect(printed.code, printed.output).toBe(0);
			const newest = findSetupLink(printed.output);
			expect(newest, printed.output).toBeDefined();

			const migratedAgain = await database.cli(null, "migrate", "--yes");
			expect(migratedAgain.code, migratedAgain.output).toBe(0);
			expect(findSetupLink(migratedAgain.output)).toBeUndefined();

			const visitor = server.session();
			expect((await createFirstAdmin(visitor)).status).toBe(400);
			//* the newest link replaced the one the server made when it started
			expect(server.setupLink).toBeDefined();
			expect((await createFirstAdmin(visitor, server.setupLink)).status).toBe(
				401,
			);

			expect((await createFirstAdmin(visitor, newest)).status).toBe(204);
			expect((await createFirstAdmin(visitor, newest)).status).toBe(400);
		});

		const afterSetup = await database.cli(null, "users:setup-link");
		expect(afterSetup.code, afterSetup.output).toBe(1);
		expect(findSetupLink(afterSetup.output)).toBeUndefined();
	});

	test("servers that start together make one link between them", async ({
		migrations,
	}) => {
		const database = await migrations.database();
		const migrated = await database.cli(null, "migrate", "--yes");
		expect(migrated.code, migrated.output).toBe(0);

		const links = await Promise.all(
			Array.from({ length: 4 }, () =>
				database.serve(null, async (server) => server.setupLink),
			),
		);
		expect(links.filter((link) => link !== undefined)).toHaveLength(1);
	});
});
