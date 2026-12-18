import { cloudflare } from "@lucidcms/cloudflare";
import { cloudflareEmail } from "@lucidcms/cloudflare-email";
import { cloudflareImages } from "@lucidcms/cloudflare-images";
import { cloudflareKv } from "@lucidcms/cloudflare-kv";
import { cloudflareQueues } from "@lucidcms/cloudflare-queues";
import { cloudflareR2 } from "@lucidcms/cloudflare-r2";
import { defineConfig } from "@lucidcms/core";
import { durableSqlite } from "@lucidcms/durable-sqlite";
import { pages } from "@lucidcms/pages";
import z from "zod";
import PageCollection from "./src/collections/pages.js";

export const env = z.object({
	ENCRYPTION_SECRET: z.string(),
	COOKIE_SECRET: z.string(),
	REFRESH_TOKEN_SECRET: z.string(),
	ACCESS_TOKEN_SECRET: z.string(),
	LUCID_CMS_URL: z.url().default("http://localhost:6543"),
});

export default defineConfig({
	env: env,
	runtime: cloudflare,
	db: durableSqlite,
	config: (env) => ({
		url: env.LUCID_CMS_URL,
		secrets: {
			encryption: env.ENCRYPTION_SECRET,
			signing: env.COOKIE_SECRET,
			refreshToken: env.REFRESH_TOKEN_SECRET,
			accessToken: env.ACCESS_TOKEN_SECRET,
		},
		collections: [PageCollection],
		plugins: [
			pages({
				collections: [
					{
						key: PageCollection.key,
					},
				],
			}),
			cloudflareEmail({ events: true }),
			cloudflareImages(),
			cloudflareKv(),
			cloudflareQueues(),
			cloudflareR2(),
		],
	}),
});
