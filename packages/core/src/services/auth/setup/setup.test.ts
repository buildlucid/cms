import { Hono } from "hono";
import { afterAll, beforeAll, beforeEach, expect, test, vi } from "vitest";
import constants from "../../../constants/constants.js";
import setupController from "../../../libs/http/controllers/auth/setup.js";
import {
	copy,
	createTranslationStore,
	translate,
} from "../../../libs/i18n/index.js";
import { OptionsRepository } from "../../../libs/repositories/index.js";
import type { LucidHonoGeneric } from "../../../types/hono.js";
import { LucidError } from "../../../utils/errors/index.js";
import createServiceContext from "../../../utils/services/create-service-context.js";
import type { ServiceContext } from "../../../utils/services/types.js";
import getTestConfig from "../../../utils/test-helpers/get-test-config.js";
import createInitialAdmin from "../../users/create-initial-admin.js";
import createLink from "./create-link.js";
import validateToken from "./validate-token.js";

const state = vi.hoisted(() => ({
	context: undefined as ServiceContext | undefined,
}));
vi.mock("../../../libs/http/utils/create-service-context.js", () => ({
	default: () => state.context,
}));
//* the endpoint's own checks for the token are under test, not its CSRF and rate limits
vi.mock("../../../libs/http/middleware/validate-csrf.js", () => ({
	default: () => async (_c: unknown, next: () => Promise<void>) => next(),
}));
vi.mock("../../../libs/http/middleware/rate-limiter.js", () => ({
	default: () => async (_c: unknown, next: () => Promise<void>) => next(),
}));

const testConfig = getTestConfig();
const expirationMs = constants.setupToken.expirationMinutes * 60 * 1000;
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
	state.context = context;
});

//* every test starts before the first account exists
beforeEach(async () => {
	await context.db.kysely.deleteFrom("lucid_users").execute();
	await context.db.kysely
		.deleteFrom("lucid_options")
		.where("name", "=", "setup_token")
		.execute();
});

const app = new Hono<LucidHonoGeneric>()
	.use(async (c, next) => {
		c.set("config", context.config);
		await next();
	})
	.post("/setup", ...setupController)
	.onError((error, c) =>
		error instanceof LucidError
			? c.json(error.error, error.error.status === 401 ? 401 : 400)
			: c.json({}, 500),
	);

const account = {
	email: "first@test.local",
	username: "first",
	password: "First-account-password-1!",
};

/** Reads the token from a created setup link. */
const readToken = (linkRes: Awaited<ReturnType<typeof createLink>>) => {
	expect(linkRes.error).toBeUndefined();
	const link = linkRes.data?.status === "created" ? linkRes.data.link : "";
	return new URL(link).searchParams.get("token") ?? "";
};

/** Creates a setup link and returns the token from it. */
const createToken = async () => readToken(await createLink(context));

const countUsers = async () => {
	const users = await context.db.kysely
		.selectFrom("lucid_users")
		.select("id")
		.execute();
	return users.length;
};

const readStoredToken = () =>
	context.db.kysely
		.selectFrom("lucid_options")
		.select(["value_text", "value_int"])
		.where("name", "=", "setup_token")
		.executeTakeFirst();

test("links open the admin's setup screen, store only a hash and replace the last one", async () => {
	const firstRes = await createLink(context);
	expect(firstRes.data).toEqual({
		status: "created",
		link: expect.stringMatching(
			/^http:\/\/localhost:6543\/admin\/setup\?token=[a-f0-9]{64}$/,
		),
	});
	const first = readToken(firstRes);

	const stored = await readStoredToken();
	expect(stored?.value_text).toMatch(/^[a-f0-9]{64}$/);
	expect(stored?.value_text).not.toBe(first);

	const second = await createToken();
	expect(
		(await validateToken(context, { token: first })).error?.message,
	).toEqual(copy("server:core.setup.token.invalid.message"));
	expect(
		(await validateToken(context, { token: second })).error,
	).toBeUndefined();
});

test("a server start creates a link, keeps one that hasn't expired, and replaces one that has", async () => {
	const token = readToken(await createLink(context, { keepUnexpired: true }));

	expect(await createLink(context, { keepUnexpired: true })).toEqual({
		error: undefined,
		data: { status: "kept" },
	});
	expect((await validateToken(context, { token })).error).toBeUndefined();

	vi.useFakeTimers({ toFake: ["Date"], shouldAdvanceTime: true });
	try {
		vi.setSystemTime(Date.now() + expirationMs + 1000);
		const replaced = readToken(
			await createLink(context, { keepUnexpired: true }),
		);
		expect(replaced).not.toBe(token);
		expect(
			(await validateToken(context, { token: replaced })).error,
		).toBeUndefined();
	} finally {
		vi.useRealTimers();
	}
});

test("the conditional write treats a stored option without an expiry as expired", async () => {
	const Options = new OptionsRepository(context.db);
	const data = (value_text: string, value_int: number | null) => ({
		name: "setup_token" as const,
		value_text,
		value_int,
		value_bool: null,
	});
	const inAnHour = () => Date.now() + 60 * 60 * 1000;

	await Options.upsertSingle({ data: data("no-expiry", null) });
	expect(
		await Options.upsertIfExpired({ data: data("first", inAnHour()) }),
	).toEqual({ error: undefined, data: true });
	expect(
		await Options.upsertIfExpired({ data: data("second", inAnHour()) }),
	).toEqual({ error: undefined, data: false });
	expect((await readStoredToken())?.value_text).toBe("first");
});

test("wrong and expired tokens are refused with their own messages", async () => {
	expect(
		(await validateToken(context, { token: "not-a-token" })).error,
	).toMatchObject({
		status: 401,
		message: copy("server:core.setup.token.invalid.message"),
	});

	const token = await createToken();
	vi.useFakeTimers({ toFake: ["Date"], shouldAdvanceTime: true });
	try {
		vi.setSystemTime(Date.now() + expirationMs + 1000);
		expect((await validateToken(context, { token })).error).toMatchObject({
			status: 401,
			message: copy("server:core.setup.token.expired.message"),
		});
	} finally {
		vi.useRealTimers();
	}
});

test("the first account uses up its token, and no link is made once it exists", async () => {
	const wrongRes = await createInitialAdmin(context, {
		...account,
		token: "not-a-token",
	});
	expect(wrongRes.error?.status).toBe(401);
	expect(await countUsers()).toBe(0);

	const token = await createToken();
	const createdRes = await createInitialAdmin(context, { ...account, token });
	expect(createdRes.error).toBeUndefined();
	expect(await readStoredToken()).toBeUndefined();

	expect(await createLink(context)).toEqual({
		error: undefined,
		data: { status: "account-exists" },
	});
	expect(await readStoredToken()).toBeUndefined();

	const againRes = await createInitialAdmin(context, {
		...account,
		email: "second@test.local",
		username: "second",
		token,
	});
	expect(againRes.error?.message).toEqual(
		copy("server:core.setup.already.completed"),
	);
	expect(await countUsers()).toBe(1);
});

test("the setup endpoint needs the token from a setup link", async () => {
	const send = (body: Record<string, unknown>) =>
		app.request("http://localhost:6543/setup", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({
				...account,
				passwordConfirmation: account.password,
				...body,
			}),
		});
	const token = await createToken();

	const missing = await send({});
	expect(missing.status).toBe(400);
	expect((await missing.json()).issues).toEqual([
		expect.objectContaining({
			path: ["token"],
			message: translate("server:core.setup.token.missing.message"),
		}),
	]);

	const wrong = await send({ token: "not-a-token" });
	expect(wrong.status).toBe(401);
	expect((await wrong.json()).message).toEqual(
		copy("server:core.setup.token.invalid.message"),
	);
	expect(await countUsers()).toBe(0);

	expect((await send({ token })).status).toBe(204);
	expect(await countUsers()).toBe(1);
});
