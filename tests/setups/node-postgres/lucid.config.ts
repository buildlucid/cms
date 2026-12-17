import { defineConfig } from "@lucidcms/core";
import { node } from "@lucidcms/node";
import { postgres } from "@lucidcms/postgres";
import { workerQueues } from "@lucidcms/worker-queues";
import { harnessEnv } from "#harness/config";
import { getDatabaseUrl } from "../../shared/config/config.ts";
import {
	FORMS_EMAIL_TEMPLATES,
	formsPlugin,
} from "../../shared/config/fragments/forms.ts";
import {
	ArticleCollection,
	GuideCollection,
	localization,
} from "../../shared/config/fragments/localization.ts";
import { nodeHarnessConfig } from "../../shared/config/node-config.ts";

export const env = harnessEnv;

export default defineConfig({
	env,
	runtime: node,
	db: postgres((env) => ({ url: getDatabaseUrl(env) })),
	config: (env) =>
		nodeHarnessConfig(env, {
			localization,
			collections: [ArticleCollection, GuideCollection],
			sources: { emails: [FORMS_EMAIL_TEMPLATES] },
			plugins: [
				formsPlugin({ localized: true }),
				//* host mode runs a stand-in with the same key, as nothing is built to start the thread from
				workerQueues(),
			],
		}),
});
