import { cloudflare } from "@lucidcms/cloudflare";
import { defineConfig } from "@lucidcms/core";
import { postgres } from "@lucidcms/postgres";
import z from "zod";
import {
	cloudflareHarnessConfig,
	cloudflareHarnessEnv,
} from "../../shared/config/cloudflare-config.ts";

/** A Worker reads its database from a Hyperdrive binding, which `cloudflare.config.ts` points at the harness's database. */
export const env = cloudflareHarnessEnv.extend({
	LUCID_DB: z.object({ connectionString: z.string() }),
});

export default defineConfig({
	env,
	runtime: cloudflare((env) => ({
		inspectorPort: false,
		server: { port: Number(env.HARNESS_PORT ?? 6543), hostname: "127.0.0.1" },
	})),
	db: postgres((values) => {
		const { LUCID_DB, HARNESS_DATABASE_URL } = env.parse(values);
		// oxlint-disable-next-line lucid/comments -- Hyperdrive drops the query string, PGlite needs max=1
		// Hyperdrive drops the local URL's query string. PGlite needs its single-connection limit.
		const max = new URL(HARNESS_DATABASE_URL).searchParams.get("max");
		return {
			url: LUCID_DB.connectionString,
			max: max === null ? undefined : Number(max),
		};
	}),
	config: cloudflareHarnessConfig,
});
