import { Hono } from "hono";
import { afterAll, expect, test } from "vitest";
import type { LucidHonoGeneric } from "../../../types/hono.js";
import getTestConfig from "../../../utils/test-helpers/get-test-config.js";
import generateToken from "./generate-token.js";

const testConfig = getTestConfig();
afterAll(testConfig.destroy);

const app = new Hono<LucidHonoGeneric>().get("/", async (c) => {
	c.set("config", await testConfig.getConfig());
	const token = await generateToken(c);
	return c.text(token.data ?? "");
});

const ask = async (cookie?: string) => {
	const response = await app.request("https://cms.test/", {
		headers: cookie ? { Cookie: `_csrf=${cookie}` } : {},
	});
	const token = await response.text();
	expect(response.headers.get("Set-Cookie")).toContain(`_csrf=${token};`);
	return token;
};

test("every tab in a browser is given the same token", async () => {
	const token = await ask();

	expect(token).toMatch(/^[0-9a-f]{64}$/);
	expect(await ask(token)).toBe(token);
	expect(await ask()).not.toBe(token);
});

test("a cookie that isn't one of our tokens is replaced", async () => {
	expect(await ask("chosen-by-someone-else")).toMatch(/^[0-9a-f]{64}$/);
});
