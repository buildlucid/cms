import type { LucidHonoGeneric } from "@lucidcms/core/types";
import { Hono } from "hono";
import { expect, test } from "vitest";
import platformContextExtension from "./platform-context-extension.js";

test("only a dispatcher that passes a generation can set the content change", async () => {
	const app = new Hono<LucidHonoGeneric>();
	await platformContextExtension.register(app, {} as never);
	app.get("/", (c) =>
		c.json([c.get("contentGeneration"), c.get("contentChange")]),
	);
	const read = async (
		props: unknown,
		headers: HeadersInit = { "Lucid-Content-Change": "7" },
	) => {
		const ctx = { props, waitUntil: () => {} };
		const request = new Request("https://example.com/", { headers });
		return (await app.fetch(request, {}, ctx as never)).json();
	};

	expect(await read({ generation: "site" })).toEqual(["site", "site:7"]);
	expect(await read({ generation: "site" }, {})).toEqual(["site", "site"]);
	expect(await read(undefined)).toEqual([null, null]);
});
