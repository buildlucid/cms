import { afterAll, beforeAll, expect, test } from "vitest";
import executeHooks from "../../libs/hooks/execute-hooks.js";
import { createTranslationStore } from "../../libs/i18n/index.js";
import { LucidError } from "../errors/index.js";
import getTestConfig from "../test-helpers/get-test-config.js";
import createServiceContext from "./create-service-context.js";
import handleServiceResult from "./handle-service-result.js";
import { transactional } from "./transactions/index.js";
import type { ServiceFn } from "./types.js";

const testConfig = getTestConfig();

beforeAll(async () => {
	await testConfig.migrate();
});
afterAll(async () => {
	await testConfig.destroy();
});

test("keeps reported errors and adds missing details", async () => {
	const result = await handleServiceResult(
		Promise.reject(new LucidError({ status: 409, message: "Conflict" })),
		{ defaultError: { status: 500, code: "write_failed" } },
	);
	expect(result.error).toMatchObject({ status: 409, code: "write_failed" });
});

test("keeps the cause of an unexpected failure", async () => {
	const cause = new Error("Could not commit");
	const result = await handleServiceResult(Promise.reject(cause));
	expect(result.error?.cause).toBe(cause);
});

test("a hook that throws a LucidError rolls back and keeps its details", async () => {
	const config = await testConfig.getConfig();
	const database = await testConfig.getDatabase();
	const collectionKey = "transaction-test-hook-throw";
	const context = createServiceContext({
		config: {
			...config,
			hooks: [
				{
					service: "media",
					event: "afterRestore",
					handler: async () => {
						throw new LucidError({ status: 409, message: "Not allowed" });
					},
				},
			],
		},
		database,
		translationStore: createTranslationStore({
			defaultLocale: "en",
			bundles: {},
		}),
	});

	const createThenRunHooks: ServiceFn<[], undefined> = async (service) => {
		await service.db.kysely
			.insertInto("lucid_collections")
			.values({ key: collectionKey })
			.execute();

		return executeHooks(
			service,
			{ service: "media", event: "afterRestore", config: service.config },
			{ meta: { actor: { type: "system" } }, data: { ids: [1] } },
		);
	};

	const result = await handleServiceResult(
		transactional(createThenRunHooks)(context),
	);

	expect(result.error?.status).toBe(409);
	expect(context.translate(result.error?.message)).toBe("Not allowed");
	expect(
		await database.client
			.selectFrom("lucid_collections")
			.select("key")
			.where("key", "=", collectionKey)
			.executeTakeFirst(),
	).toBeUndefined();
});
