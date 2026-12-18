import type { PublicErrorData } from "@lucidcms/types";
import { Scalar } from "@scalar/hono-api-reference";
import { Hono } from "hono";
import { requestId } from "hono/request-id";
import { secureHeaders } from "hono/secure-headers";
import type { StatusCode } from "hono/utils/http-status";
import constants from "../../constants/constants.js";
import type {
	EnvironmentVariables,
	ResolvedLucidConfig,
} from "../../exports/types.js";
import type {
	LucidExecutionContext,
	LucidHonoGeneric,
} from "../../types/hono.js";
import {
	codeForStatus,
	LucidError,
	translateErrorData,
} from "../../utils/errors/index.js";
import type LucidDatabase from "../db/client/lucid-database.js";
import { createTranslator, resolveInterfaceLocale } from "../i18n/index.js";
import type { TranslationStore } from "../i18n/types.js";
import { trackSchedulerWrites } from "../jobs/scheduler/wake.js";
import logger from "../logger/index.js";
import requestIdStorage from "../logger/request-id-storage.js";
import type { LucidAdapterInstances } from "../runtime/create-lucid-adapters.js";
import type { AdapterRuntimeContext } from "../runtime/types.js";
import createCorsMiddleware from "./middleware/cors.js";
import defaultCacheControl from "./middleware/default-cache-control.js";
import defaultSecurityHeaders from "./middleware/default-security-headers.js";
import logRoute from "./middleware/log-route.js";
import noIndex from "./middleware/no-index.js";
import serverTiming from "./middleware/server-timing.js";
import createDocumentHandler from "./openapi/create-document-handler.js";
import contentRoleRoutes from "./routes/content-role.js";
import routes from "./routes/index.js";
import type { HttpExtension, HttpExtensionPhase } from "./types.js";
import createServiceContext from "./utils/create-service-context.js";
import getSecurityHeaders from "./utils/get-security-headers.js";
import registerCustomRoutes from "./utils/register-custom-routes.js";
import runHttpExtensions from "./utils/run-http-extensions.js";

const invocationSymbol = Symbol("@lucidcms/core:http-invocation");

type HttpInvocation = {
	db: LucidDatabase;
	env?: EnvironmentVariables;
	executionContext: LucidExecutionContext;
};

type HttpInvocationBindings = EnvironmentVariables & {
	[invocationSymbol]: HttpInvocation;
};

const createInvocationBindings = (
	invocation: HttpInvocation,
	requestBindings?: object,
): HttpInvocationBindings => {
	const bindings = Object.create(
		invocation.env ?? null,
	) as HttpInvocationBindings;
	if (requestBindings) {
		// Node bindings expose request state such as `socket` through descriptors,
		// so preserve them rather than flattening values with object spread.
		Object.defineProperties(
			bindings,
			Object.getOwnPropertyDescriptors(requestBindings),
		);
	}
	Object.defineProperty(bindings, invocationSymbol, {
		value: invocation,
	});
	return bindings;
};

/** Registers the host's HTTP routes once, on its first request. */
const createApp = async (props: {
	config: ResolvedLucidConfig;
	translationStore: TranslationStore;
	runtimeContext: AdapterRuntimeContext;
	adapters: LucidAdapterInstances;
	http?: {
		extensions?: HttpExtension[];
	};
}) => {
	const app = new Hono<LucidHonoGeneric>();
	const runtimeExtensions = props.http?.extensions ?? [];
	const projectExtensions = props.config.http.extensions;
	const register = (phase: HttpExtensionPhase) =>
		runHttpExtensions({
			app,
			config: props.config,
			phase,
			extensions:
				phase === "beforeMiddleware"
					? [...runtimeExtensions, ...projectExtensions]
					: [...projectExtensions, ...runtimeExtensions],
		});
	app
		.use(
			requestId({
				headerName: constants.headers.requestId,
			}),
		)
		.use((c, next) => requestIdStorage.run(c.get("requestId"), next))
		//* before extensions, so a response one sends early still gets it
		.use(defaultCacheControl);

	await register("beforeMiddleware");

	app
		.use(logRoute)
		.use(noIndex)
		.use(createCorsMiddleware(props.config))
		.use(
			secureHeaders(
				getSecurityHeaders(
					props.config.http.security.headers,
					props.adapters.cdn,
				),
			),
		)
		.use(defaultSecurityHeaders(props.config.http.security.headers))
		.use(async (c, next) => {
			const invocation = (c.env as HttpInvocationBindings | undefined)?.[
				invocationSymbol
			];
			if (!invocation) {
				throw new LucidError({
					message:
						"Lucid HTTP requests must be handled with an active runtime invocation.",
				});
			}

			c.set("config", props.config);
			c.set(
				"db",
				trackSchedulerWrites(invocation.db, {
					runtimeContext: props.runtimeContext,
					getContext: () => createServiceContext(c),
				}),
			);
			c.set("translationStore", props.translationStore);
			c.set("runtimeContext", props.runtimeContext);
			c.set("queue", props.adapters.queue);
			c.set("kv", props.adapters.kv);
			c.set("mediaStorage", props.adapters.mediaStorage);
			c.set("mediaDelivery", props.adapters.mediaDelivery);
			c.set("email", props.adapters.email);
			c.set("captcha", props.adapters.captcha);
			c.set("cdn", props.adapters.cdn);
			c.set("agentRunner", props.adapters.agentRunner);
			c.set("env", invocation.env ?? null);
			c.set("cf", c.get("cf") ?? null);
			c.set("ctx", {
				...c.get("ctx"),
				...invocation.executionContext,
			});
			await next();
		})
		.use(serverTiming)
		.route("/", props.config.role === "content" ? contentRoleRoutes : routes)
		.onError(async (err, c) => {
			const locale = resolveInterfaceLocale({
				config: props.config,
				locale: c.req.header(constants.headers.interfaceLocale),
				acceptLanguage: c.req.header("Accept-Language"),
			});
			const translate = createTranslator({
				store: props.translationStore,
				locale,
			});

			if (err instanceof LucidError) {
				const error = translateErrorData(err.error, translate);
				const status = error.status ?? 500;

				//* an error with no status was not written as a response, so it is unexpected here
				if (error.status === undefined) {
					logger.error({
						error: err,
						event: "http.unhandled.error",
						message: err.message,
						scope: constants.logScopes.http,
					});
				}

				c.status(status as StatusCode);
				return c.json({
					name: error.name,
					message: error.message,
					status,
					errors: error.errors,
					code: error.code ?? codeForStatus(status),
					key: error.key,
				} satisfies PublicErrorData);
			}

			logger.error({
				error: err,
				event: "http.unhandled.error",
				message: err.message,
				scope: constants.logScopes.http,
			});

			// @ts-expect-error
			if (err?.statusCode === 429) {
				const resetSeconds = c.res.headers.get("Retry-After") ?? 0;
				c.status(429);
				return c.json({
					code: "rate_limit",
					name: translate("server:core.rate.limit.error.name"),
					message: translate("server:core.rate.limit.exceeded.message", {
						data: {
							resetSeconds,
						},
					}),
					status: 429,
				} satisfies PublicErrorData);
			}

			c.status(500);
			return c.json({
				name: translate("server:core.errors.default.name"),
				message: err.message
					? err.message
					: translate("server:core.errors.default.message"),
				status: constants.errors.status,
				errors: constants.errors.errors,
				code: constants.errors.code,
			} satisfies PublicErrorData);
		})
		.notFound((c) => {
			const locale = resolveInterfaceLocale({
				config: props.config,
				locale: c.req.header(constants.headers.interfaceLocale),
				acceptLanguage: c.req.header("Accept-Language"),
			});
			const translate = createTranslator({
				store: props.translationStore,
				locale,
			});

			c.status(404);

			const apiPath = constants.paths.api;

			if (c.req.path === apiPath || c.req.path.startsWith(`${apiPath}/`)) {
				return c.json({
					status: 404,
					code: "not_found",
					name: translate("server:core.routes.not.found"),
					message: translate("server:core.routes.not.found.message"),
				} satisfies PublicErrorData);
			}
			return c.text(translate("server:core.pages.not.found"));
		});

	registerCustomRoutes(app, props.config.http.routes);
	await register("afterRoutes");

	if (props.config.http.docs?.enabled) {
		app.get(
			`${constants.paths.api}/openapi`,
			createDocumentHandler(app, props.config),
		);
		app.get(
			constants.openApiDocsRoute,
			Scalar({
				url: `${constants.paths.api}/openapi`,
				pageTitle: "Lucid CMS API",
				//* pinned, so a new Scalar release can't change the docs without an update here
				bundle:
					"https://cdn.jsdelivr.net/npm/@scalar/api-reference@1.78.0/esm.js",
				theme: "saturn",
				showDeveloperTools: "never",
				defaultHttpClient: {
					targetKey: "node",
					clientKey: "fetch",
				},
			}),
		);
	}

	await register("afterSetup");
	await register("fallback");

	return (options: {
		request: Request;
		db: LucidDatabase;
		env?: EnvironmentVariables;
		executionContext: LucidExecutionContext & {
			props?: unknown;
			exports?: unknown;
		};
		requestBindings?: object;
	}) =>
		app.fetch(
			options.request,
			createInvocationBindings(
				{
					db: options.db,
					env: options.env,
					executionContext: options.executionContext,
				},
				options.requestBindings,
			),
			{
				...options.executionContext,
				passThroughOnException:
					options.executionContext.passThroughOnException ?? (() => {}),
				props: options.executionContext.props,
			},
		);
};

export default createApp;
