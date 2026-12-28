import { afterAll, assert, beforeAll, expect, test, vi } from "vitest";
import inviteUser from "../../../services/users/invite-single.js";
import createServiceContext from "../../../utils/services/create-service-context.js";
import type { ServiceContext } from "../../../utils/services/types.js";
import getTestConfig from "../../../utils/test-helpers/get-test-config.js";
import { createTranslationStore } from "../../i18n/index.js";
import { invalidateHttpCacheTags } from "../../kv/http-cache.js";
import createToolkit from "../create-toolkit.js";

vi.mock(import("../../kv/http-cache.js"), async (importOriginal) => {
	const actual = await importOriginal();
	return {
		...actual,
		invalidateHttpCacheTags: vi.fn(actual.invalidateHttpCacheTags),
	};
});

const fixture = getTestConfig();
let context: ServiceContext;

beforeAll(async () => {
	await fixture.migrate();
	context = createServiceContext({
		config: await fixture.getConfig(),
		database: await fixture.getDatabase(),
		translationStore: createTranslationStore({
			defaultLocale: "en",
			bundles: {},
		}),
	});
});
afterAll(() => fixture.destroy());

test("tracks user reads, which a new user changes", async () => {
	const invited = await inviteUser(context, {
		email: "ada@example.test",
		username: "ada",
		roleIds: [],
		auth: { superAdmin: true, permissions: [] },
	});
	assert(!invited.error);
	expect(invalidateHttpCacheTags).toHaveBeenCalledWith(expect.anything(), [
		"content-users",
	]);

	const cache = { tag: vi.fn(async () => {}), noStore: vi.fn() };
	const { users } = createToolkit({ ...context, cache });
	const user = await users.getSingle({ id: invited.data });
	expect(user.data?.username).toBe("ada");
	await users.getMultiple();
	expect(cache.tag.mock.calls).toEqual([["content-users"], ["content-users"]]);
});
