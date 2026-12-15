import type { ResolvedLucidConfig } from "../../types/config.js";
import { LucidError } from "../../utils/errors/index.js";
import createServiceContext from "../../utils/services/create-service-context.js";
import {
	TransactionOwner,
	transactionOwner,
} from "../../utils/services/transactions/owner.js";
import type {
	CreateServiceContextOptions,
	ServiceContext,
} from "../../utils/services/types.js";
import { resolveConfigDefinition } from "../config/resolve-config-definition.js";
import type TableRegistry from "../db/client/table/registry.js";
import createLucidDatabase from "../db/create-lucid-database.js";
import createLucidTableRegistry from "../db/create-lucid-table-registry.js";
import type { DatabaseConnection } from "../db/types.js";
import type { HttpExtension } from "../http/types.js";
import prepareTranslations from "../i18n/prepare-translations.js";
import { setProjectTranslations } from "../i18n/translate.js";
import type { TranslationBundles, TranslationStore } from "../i18n/types.js";
import logger, { registerHostLogger } from "../logger/index.js";
import type { LoggerOverride } from "../logger/types.js";
import type { StandardSchemaV1 } from "../standard-schema/types.js";
import createToolkit from "../toolkit/create-toolkit.js";
import type { Toolkit } from "../toolkit/types.js";
import contentRoleChecks from "./content-role-checks.js";
import createLucidAdapters, {
	type LucidAdapterDefaults,
	type LucidAdapterInstances,
	type LucidAdapterOverrides,
	type LucidAdapters,
} from "./create-lucid-adapters.js";
import featureSupportChecks from "./feature-support-checks.js";
import parseEnv from "./parse-env.js";
import parseExecutionContext from "./parse-execution-context.js";
import type {
	AdapterKeys,
	AdapterRuntimeContext,
	DatabaseConnectionScope,
	EnvironmentVariables,
	LucidConfigDefinition,
	LucidConfigDefinitionMeta,
} from "./types.js";

type CreateLucidHostSharedOptions = {
	runtimeContext: AdapterRuntimeContext;
	/** Adapter instances to use instead of their configured equivalents. */
	adapterOverrides?: LucidAdapterOverrides;
	/** Adapter instances the runtime supplies, such as its agent runner, which `adapterOverrides` still replace. */
	adapterDefaults?: LucidAdapterDefaults;
	http?: {
		extensions?: HttpExtension[];
	};
	/** Determines who owns live database connections created by this host. */
	databaseScope: DatabaseConnectionScope;
	/** Overrides the logger for the lifetime of this host. */
	logger?: LoggerOverride;
};

/** Options used to create a Lucid instance within another framework or host. */
export type CreateLucidHostOptions = CreateLucidHostSharedOptions &
	(
		| {
				definition: LucidConfigDefinition;
				envSchema?: StandardSchemaV1;
				env?: Record<string, unknown>;
				translationBundles?: TranslationBundles;
				meta?: LucidConfigDefinitionMeta;
		  }
		| {
				config: ResolvedLucidConfig;
				translationStore: TranslationStore;
				env?: EnvironmentVariables;
		  }
	);

/** One request, scheduled event or other runtime invocation of a Lucid host. */
export type LucidInvocation = {
	/** Returns the fully initialized service context for this invocation. */
	getServiceContext(
		request?: CreateServiceContextOptions["request"],
	): Promise<ServiceContext>;
	/** Returns a public toolkit backed by this invocation. */
	getToolkit(
		request?: CreateServiceContextOptions["request"],
	): Promise<Toolkit>;
	/** Handles an HTTP request using this invocation's database connection. */
	handle(options: {
		request: Request;
		executionContext?: unknown;
		requestBindings?: object;
	}): Promise<Response>;
	/** Waits for registered background work before releasing invocation resources. */
	destroy(): Promise<void>;
};

/** An initialized Lucid application host owned by an external runtime. */
export type LucidHost = {
	config: ResolvedLucidConfig;
	env?: EnvironmentVariables;
	/** Parses event bindings once for tasks and invocations sharing the same environment. */
	resolveEnv(
		rawEnv?: Record<string, unknown>,
	): EnvironmentVariables | undefined;
	runtimeContext: AdapterRuntimeContext;
	adapterKeys: AdapterKeys;
	/** The host's initialized adapters, which it destroys with itself. */
	adapters: LucidAdapterInstances;
	translationStore: TranslationStore;
	issues: ReturnType<typeof featureSupportChecks>["issues"];
	createInvocation(options?: {
		env?: Record<string, unknown>;
	}): LucidInvocation;
	destroy(): Promise<void>;
};

/** Initializes the project's adapters and leaves HTTP setup to the first request. */
const createLucidHost = async (
	options: CreateLucidHostOptions,
): Promise<LucidHost> => {
	const resolved =
		"config" in options
			? {
					config: options.config,
					env: options.env,
					rawEnv: options.env,
				}
			: await resolveConfigDefinition({
					definition: options.definition,
					envSchema: options.envSchema,
					env: options.env,
					meta: options.meta,
					processConfigOptions: { skipValidation: true },
				});

	//* a server only reports on external migrations, so it needs their keys and not their code
	resolved.config.db.registerKnownExternalMigrations([
		...resolved.config.migrations.map((migration) => migration.key),
		...("meta" in options ? (options.meta?.migrationFiles ?? []) : []),
	]);

	const invocationEnvs = new WeakMap<
		Record<string, unknown>,
		EnvironmentVariables
	>();

	if (resolved.env) {
		invocationEnvs.set(resolved.env, resolved.env);
		if (resolved.rawEnv) invocationEnvs.set(resolved.rawEnv, resolved.env);
	}

	const resolveEnv = (rawEnv?: Record<string, unknown>) => {
		if (!rawEnv) return resolved.env;

		const cached = invocationEnvs.get(rawEnv);
		if (cached) return cached;

		const env =
			parseEnv(
				rawEnv,
				"definition" in options
					? (options.envSchema ?? options.definition.env)
					: undefined,
			) ?? rawEnv;
		invocationEnvs.set(rawEnv, env);
		invocationEnvs.set(env, env);
		return env;
	};

	const translationStore =
		"translationStore" in options
			? options.translationStore
			: (
					await prepareTranslations({
						config: resolved.config,
						bundles: options.translationBundles,
					})
				).translationStore;
	const releaseTranslations = setProjectTranslations(translationStore);
	const releaseLogger = registerHostLogger({
		transport: options.logger?.transport ?? resolved.config.logger.transport,
		level: options.logger?.level ?? resolved.config.logger.level,
	});

	let adapters: LucidAdapters | undefined;
	let adapterKeys: AdapterKeys;
	let issues: LucidHost["issues"];
	try {
		adapters = await createLucidAdapters({
			config: resolved.config,
			env: resolved.env,
			runtimeContext: options.runtimeContext,
			overrides: options.adapterOverrides,
			defaults: options.adapterDefaults,
		});
		adapterKeys = {
			queue: adapters.instances.queue.key,
			kv: adapters.instances.kv.key,
			mediaStorage: adapters.instances.mediaStorage.map(
				(adapter) => adapter.key,
			),
			mediaDelivery: adapters.instances.mediaDelivery.key,
			email: adapters.instances.email.key,
			database: resolved.config.db.adapter,
			cdn: adapters.instances.cdn?.key ?? null,
			captcha: adapters.instances.captcha?.key ?? null,
		};
		issues = featureSupportChecks(
			adapterKeys,
			options.runtimeContext.support,
		).issues;
		contentRoleChecks(resolved.config, adapters.instances);
	} catch (error) {
		await adapters?.destroy();
		releaseTranslations();
		await releaseLogger();
		throw error;
	}

	const loadApp = async () => {
		const { default: createApp } = await import("../http/app.js");
		return createApp({
			config: resolved.config,
			translationStore,
			runtimeContext: options.runtimeContext,
			adapters: adapters.instances,
			http: options.http,
		});
	};

	let app: ReturnType<typeof loadApp> | undefined;
	let tableRegistry: TableRegistry | undefined;
	let destroyed = false;
	let destroyPromise: Promise<void> | undefined;
	const activeInvocations = new Set<LucidInvocation>();

	const closeDatabase = async (database: DatabaseConnection) => {
		try {
			await database.destroy();
		} catch (error) {
			logger.error({
				event: "runtime.database.destroy.failed",
				message: "Failed to close the database connection",
				data: {
					adapter: resolved.config.db.adapter,
					scope: options.databaseScope,
				},
				error,
			});
		}
	};

	/** Connections share table metadata, but each has its own bound query client. */
	const openDatabase = async (env?: EnvironmentVariables) => {
		tableRegistry ??= createLucidTableRegistry({
			adapter: resolved.config.db,
			collections: resolved.config.collections,
			tables: resolved.config.tables,
		});

		const database = await resolved.config.db.connect(env ?? {});
		try {
			const db = createLucidDatabase({
				client: database.client,
				getPoolStats: database.getPoolStats,
				adapter: resolved.config.db,
				registry: tableRegistry,
			});
			return { database, db };
		} catch (error) {
			await closeDatabase(database);
			throw error;
		}
	};

	/** The host or invocation that owns this scope shares one opening attempt across callers. */
	const createDatabaseScope = (env?: EnvironmentVariables) => {
		let pending: ReturnType<typeof openDatabase> | undefined;
		return {
			get: () => {
				pending ??= openDatabase(env).catch((error) => {
					pending = undefined;
					throw error;
				});
				return pending;
			},
			destroy: async () => {
				// The caller already received any error opening the connection.
				const opened = await pending?.catch(() => undefined);
				if (opened) await closeDatabase(opened.database);
			},
		};
	};

	const runtimeDatabase =
		options.databaseScope === "runtime"
			? createDatabaseScope(resolved.env)
			: undefined;

	return {
		config: resolved.config,
		env: resolved.env,
		resolveEnv,
		runtimeContext: options.runtimeContext,
		adapterKeys,
		adapters: adapters.instances,
		translationStore,
		issues,
		createInvocation: (invocationOptions?: {
			env?: Record<string, unknown>;
		}): LucidInvocation => {
			if (destroyed) {
				throw new LucidError({
					message: "Cannot use a Lucid host after it has been destroyed.",
				});
			}

			const env = resolveEnv(invocationOptions?.env);
			const databaseScope = runtimeDatabase ?? createDatabaseScope(env);
			let invocationDestroyed = false;
			let invocationDestroyPromise: Promise<void> | undefined;
			const backgroundTasks = new Set<Promise<void>>();
			const transactions = new TransactionOwner();

			const getDatabase = () => {
				//* host destruction waits for this invocation's background work, so only its own state is checked
				if (invocationDestroyed) {
					throw new LucidError({
						message: destroyed
							? "Cannot use a Lucid host after it has been destroyed."
							: "Cannot use a Lucid invocation after it has been destroyed.",
					});
				}

				return databaseScope.get();
			};

			const getServiceContext = async (
				request?: CreateServiceContextOptions["request"],
			): Promise<ServiceContext> => {
				const { database, db } = await getDatabase();

				const context = createServiceContext({
					config: resolved.config,
					database,
					db,
					translationStore,
					env,
					runtimeContext: options.runtimeContext,
					queue: adapters.instances.queue,
					kv: adapters.instances.kv,
					mediaStorage: adapters.instances.mediaStorage,
					mediaDelivery: adapters.instances.mediaDelivery,
					email: adapters.instances.email,
					captcha: adapters.instances.captcha,
					cdn: adapters.instances.cdn,
					agentRunner: adapters.instances.agentRunner,
					request,
				});
				context[transactionOwner] = transactions;
				return context;
			};

			/** Tracks work that outlives a response, so destroy waits for it before releasing resources. */
			const waitUntil = (
				promise: Promise<unknown>,
				platformContext: ReturnType<typeof parseExecutionContext>,
			) => {
				if (invocationDestroyed) {
					throw new LucidError({
						message:
							"Cannot register background work after a Lucid invocation has been destroyed.",
					});
				}

				const task = promise
					.then(() => undefined)
					.catch((error) => {
						logger.error({
							message: "Lucid invocation background work failed",
							event: "runtime.background-task.failed",
							error,
						});
					})
					.finally(() => backgroundTasks.delete(task));

				backgroundTasks.add(task);
				platformContext?.waitUntil(task);
			};

			const invocation: LucidInvocation = {
				getServiceContext,
				getToolkit: async (request) =>
					createToolkit(await getServiceContext(request)),
				handle: async (handleOptions): Promise<Response> => {
					if (invocationDestroyPromise) {
						throw new LucidError({
							message:
								"Cannot handle a request after a Lucid invocation has started closing.",
						});
					}

					const platformContext = parseExecutionContext(
						handleOptions.executionContext,
					);
					if (!app) {
						app = loadApp().catch((error) => {
							app = undefined;
							throw error;
						});
						// Shared setup must finish even if the first client disconnects. The request reports failures.
						platformContext?.waitUntil(Promise.allSettled([app]));
					}
					const handle = await app;
					const { db } = await getDatabase();

					return handle({
						request: handleOptions.request,
						db,
						env,
						executionContext: {
							...platformContext,
							[transactionOwner]: transactions,
							waitUntil: (promise) => waitUntil(promise, platformContext),
						},
						requestBindings: handleOptions.requestBindings,
					});
				},
				destroy: async () => {
					invocationDestroyPromise ??= (async () => {
						try {
							while (backgroundTasks.size > 0) {
								await Promise.all(backgroundTasks);
							}

							invocationDestroyed = true;
							await transactions[Symbol.asyncDispose]();
							if (!runtimeDatabase) await databaseScope.destroy();
						} finally {
							activeInvocations.delete(invocation);
						}
					})();

					return invocationDestroyPromise;
				},
			};

			activeInvocations.add(invocation);
			return invocation;
		},
		destroy: async () => {
			destroyPromise ??= (async () => {
				destroyed = true;

				await Promise.allSettled([
					app,
					...Array.from(activeInvocations, (invocation) =>
						invocation.destroy(),
					),
				]);

				await Promise.all([adapters.destroy(), runtimeDatabase?.destroy()]);
				releaseTranslations();
				await releaseLogger();
			})();

			return destroyPromise;
		},
	} satisfies LucidHost;
};

export default createLucidHost;
