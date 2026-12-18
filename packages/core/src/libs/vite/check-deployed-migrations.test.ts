import { expect, test, vi } from "vitest";
import { captureCliOutput } from "../cli/output.js";
import checkDeployedMigrations from "./check-deployed-migrations.js";
import type { RuntimeTaskClient } from "./create-task-client.js";

/** Checks a deployed database with the status it reports, collecting what the check prints. */
const check = async (status: object) => {
	const run = vi.fn(async () => status) as unknown as RuntimeTaskClient;
	const lines: string[] = [];
	await captureCliOutput(
		(_stream, message) => lines.push(message),
		() => checkDeployedMigrations(run),
	);
	return { run, output: lines.join("\n") };
};

test("names pending migrations and says how the deployed database is migrated", async () => {
	const { run, output } = await check({
		executed: 3,
		pending: ["1751400000000-example"],
		missing: [],
		retired: [],
		collections: {
			pending: [{ collectionKey: "page", assessment: { reasons: [] } }],
		},
	});

	expect(run).toHaveBeenCalledExactlyOnceWith("migrate:status", {});
	expect(output).toContain("2 pending migrations");
	expect(output).toContain("1751400000000-example");
	expect(output).toContain("page (collection tables)");
	expect(output).toContain(
		"Deploy, then run `lucidcms migrate --remote` to migrate it.",
	);
});

test("prints nothing when the deployed database is up to date", async () => {
	const { output } = await check({
		executed: 3,
		pending: [],
		missing: [],
		retired: [],
		collections: { pending: [] },
	});

	expect(output).toBe("");
});
