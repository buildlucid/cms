import createLucidDatabase from "../../libs/db/create-lucid-database.js";
import { passthroughEmailAdapterInstance } from "../../libs/email/adapters/passthrough.js";
import { createTranslator } from "../../libs/i18n/index.js";
import { trackSchedulerWrites } from "../../libs/jobs/scheduler/wake.js";
import passthroughKvAdapter from "../../libs/kv/adapters/passthrough.js";
import passthroughMediaDeliveryAdapter from "../../libs/media-delivery/adapters/passthrough.js";
import combineMediaDelivery from "../../libs/media-delivery/combine-delivery.js";
import inlineQueueAdapter from "../../libs/queue/adapters/inline.js";
import createToolkit from "../../libs/toolkit/create-toolkit.js";
import type { CreateServiceContextOptions, ServiceContext } from "./types.js";

/**
 * Internal helper for building service contexts outside the HTTP request pipeline.
 * HTTP service contexts resolve request metadata and locale from the Hono context.
 * With a runtime scheduler, the context's writes wake it.
 */
const createServiceContext = (
	options: CreateServiceContextOptions,
): ServiceContext => {
	const locale = options.config.translations.defaultLocale;

	const context: ServiceContext = {
		db:
			options.db ??
			createLucidDatabase({
				client: options.database.client,
				getPoolStats: options.database.getPoolStats,
				adapter: options.config.db,
				collections: options.config.collections,
				tables: options.config.tables,
			}),
		config: options.config,
		env: options.env ?? null,
		runtimeContext: options.runtimeContext,
		queue: options.queue ?? inlineQueueAdapter(),
		kv: options.kv ?? passthroughKvAdapter(),
		mediaStorage: options.mediaStorage ?? [],
		mediaDelivery:
			options.mediaDelivery ??
			combineMediaDelivery(
				passthroughMediaDeliveryAdapter(),
				options.mediaStorage ?? [],
				options.cdn?.url,
			),
		email: options.email ?? passthroughEmailAdapterInstance,
		captcha: options.captcha ?? null,
		cdn: options.cdn ?? null,
		agentRunner: options.agentRunner ?? null,
		createToolkit,
		translate: createTranslator({
			store: options.translationStore,
			locale,
		}),
		request: {
			url: options.request?.url ?? options.config.url,
			ipAddress: options.request?.ipAddress ?? null,
			locale,
		},
	};
	context.db = trackSchedulerWrites(context.db, {
		runtimeContext: options.runtimeContext,
		getContext: () => context,
	});

	return context;
};

export default createServiceContext;
