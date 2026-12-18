import { cloudflare } from "@lucidcms/cloudflare";
import { cloudflareImages } from "@lucidcms/cloudflare-images";
import { cloudflareKv } from "@lucidcms/cloudflare-kv";
import { cloudflareR2 } from "@lucidcms/cloudflare-r2";
import { defineConfig } from "@lucidcms/core";
import { durableSqlite } from "@lucidcms/durable-sqlite";
import { pages } from "@lucidcms/pages";
import z from "zod";
import PageCollection from "./src/collections/pages.js";

export const env = z.object({
	LUCID_SECRET: z.string().length(64),
	/** The CMS's public address, such as its workers.dev URL or custom domain. */
	LUCID_CMS_URL: z.url(),
});

export default defineConfig({
	env: env,
	runtime: cloudflare,
	// Before the first deploy, choose the database's region, such as:
	// db: durableSqlite({ locationHint: "weur" }),
	db: durableSqlite,
	config: (env) => ({
		url: env.LUCID_CMS_URL,
		secrets: env.LUCID_SECRET,
		collections: [PageCollection],
		plugins: [
			pages({
				collections: [
					{
						key: "page",
					},
				],
			}),
			cloudflareImages(),
			cloudflareKv(),
			cloudflareR2(),
		],
	}),
});
