import { defineConfig } from "@lucidcms/core";
import { libsql } from "@lucidcms/libsql";
import { node } from "@lucidcms/node";
import { sqliteKv } from "@lucidcms/sqlite-kv";
import { harnessEnv } from "#harness/config";
import { getDatabaseUrl } from "../../shared/config/config.ts";
import { cookiesPlugin } from "../../shared/config/fragments/cookies.ts";
import {
	FORMS_EMAIL_TEMPLATES,
	formsPlugin,
} from "../../shared/config/fragments/forms.ts";
import { nodeHarnessConfig } from "../../shared/config/node-config.ts";

export const env = harnessEnv;

export default defineConfig({
	env,
	runtime: node,
	db: libsql((env) => ({ url: getDatabaseUrl(env) })),
	config: (env) =>
		nodeHarnessConfig(env, {
			sources: { emails: [FORMS_EMAIL_TEMPLATES] },
			plugins: [
				sqliteKv({ prefix: env.HARNESS_DATABASE_URL }),
				formsPlugin(),
				cookiesPlugin(),
			],
		}),
});
