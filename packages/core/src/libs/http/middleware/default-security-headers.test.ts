import { Hono } from "hono";
import { secureHeaders } from "hono/secure-headers";
import { expect, test } from "vitest";
import getSecurityHeaders from "../utils/get-security-headers.js";
import defaultSecurityHeaders from "./default-security-headers.js";

/** An app with Lucid's security header middleware, in the order Lucid registers it. */
const app = (headers: {
	crossOriginResourcePolicy: boolean | string;
	referrerPolicy: boolean | string;
}) =>
	new Hono()
		.use(secureHeaders(getSecurityHeaders(headers, null)))
		.use(defaultSecurityHeaders(headers))
		.get("/api", (c) => c.text("ok"))
		.get("/cdn", (c) => {
			c.header("Cross-Origin-Resource-Policy", "cross-origin");
			return c.text("ok");
		})
		.get("/preview", (c) => {
			c.header("Referrer-Policy", "no-referrer");
			return c.text("ok");
		});

test.each([
	[true, "/api", "same-origin"],
	["same-site", "/api", "same-site"],
	[false, "/api", null],
	[true, "/cdn", "cross-origin"],
])("with CORP %s, %s answers %s", async (policy, path, expected) => {
	const res = await app({
		crossOriginResourcePolicy: policy,
		referrerPolicy: true,
	}).request(path);
	expect(res.headers.get("Cross-Origin-Resource-Policy")).toBe(expected);
});

test.each([
	[true, "/api", "no-referrer"],
	[
		"strict-origin-when-cross-origin",
		"/api",
		"strict-origin-when-cross-origin",
	],
	[false, "/api", null],
	["strict-origin-when-cross-origin", "/preview", "no-referrer"],
])("with Referrer-Policy %s, %s answers %s", async (policy, path, expected) => {
	const res = await app({
		crossOriginResourcePolicy: false,
		referrerPolicy: policy,
	}).request(path);
	expect(res.headers.get("Referrer-Policy")).toBe(expected);
});
