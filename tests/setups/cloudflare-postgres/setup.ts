import { defineSetup } from "#harness/setup";

export default defineSetup({
	description:
		"A Cloudflare Worker with Postgres through Hyperdrive and media in R2.",
	runtime: "cloudflare",
	database: "postgres",
	modes: ["served", "project"],
});
