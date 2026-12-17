import { cloudflare } from "@lucidcms/cloudflare";
import { defineConfig } from "@lucidcms/core";
import { durableSqlite } from "@lucidcms/durable-sqlite";
import {
	cloudflareHarnessConfig,
	cloudflareHarnessEnv,
} from "../../shared/config/cloudflare-config.ts";
import { getDatabaseUrl } from "../../shared/config/config.ts";

export const env = cloudflareHarnessEnv;

export default defineConfig({
	env,
	runtime: cloudflare((env) => ({
		inspectorPort: false,
		server: { port: Number(env.HARNESS_PORT ?? 6543), hostname: "127.0.0.1" },
		persistState: { path: getDatabaseUrl(env) },
	})),
	db: durableSqlite,
	config: cloudflareHarnessConfig,
});
