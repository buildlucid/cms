import { afterAll, beforeAll, expect, test } from "vitest";
import { createTranslationStore } from "../../libs/i18n/index.js";
import createServiceContext from "../../utils/services/create-service-context.js";
import type { ServiceContext } from "../../utils/services/types.js";
import getTestConfig from "../../utils/test-helpers/get-test-config.js";
import setupRequired from "./setup-required.js";

const testConfig = getTestConfig();
let context: ServiceContext;
afterAll(testConfig.destroy);

beforeAll(async () => {
	await testConfig.migrate();
	context = createServiceContext({
		config: await testConfig.getConfig(),
		database: await testConfig.getDatabase(),
		translationStore: createTranslationStore({
			defaultLocale: "en",
			bundles: {},
		}),
	});
});

test("a new site answers every visitor who opens it at once", async () => {
	const results = await Promise.all(
		Array.from({ length: 12 }, () => setupRequired(context)),
	);

	expect(results).toEqual(
		Array.from({ length: 12 }, () => ({
			error: undefined,
			data: { setupRequired: true },
		})),
	);
});
