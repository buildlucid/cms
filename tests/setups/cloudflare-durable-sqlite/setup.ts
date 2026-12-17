import { defineSetup } from "#harness/setup";

export default defineSetup({
	description:
		"A Cloudflare Worker with SQLite in a Durable Object and media in R2.",
	runtime: "cloudflare",
	database: "durable-sqlite",
	modes: ["served", "project"],
});
