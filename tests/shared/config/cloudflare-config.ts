import { cloudflareQueues } from "@lucidcms/cloudflare-queues";
import { cloudflareR2 } from "@lucidcms/cloudflare-r2";
import z from "zod";
import { harnessEnv } from "#harness/config";
import { harnessConfig } from "./config.ts";
import seedsPlugin from "./seeds/plugin.ts";
import { workingSeeds } from "./seeds/seeds.ts";

/** Worker setups use the harness database location for local binding settings. */
export const cloudflareHarnessEnv = harnessEnv
	.pick({
		HARNESS_DATABASE_URL: true,
		HARNESS_URL: true,
		HARNESS_OUTBOX: true,
		HARNESS_LEDGER: true,
		HARNESS_IDP_URL: true,
		LUCID_CMS_INTERNAL_REMOTE_API_URL_OVERRIDE: true,
	})
	.extend({
		HARNESS_PORT: z.coerce.number().default(6543),
	});

/** Run media and jobs against local R2 and Queues, with seeds bundled into the Worker. */
export const cloudflareHarnessConfig = (
	env: z.infer<typeof cloudflareHarnessEnv>,
) =>
	harnessConfig(env, {
		seeds: workingSeeds,
		sources: { seeds: ["../../shared/config/seeds/files"] },
		plugins: [cloudflareR2(), cloudflareQueues(), seedsPlugin(undefined)],
	});
