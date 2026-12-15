import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { SqliteAdapter } from "@lucidcms/sqlite";
import { CompiledQuery } from "kysely";
import { describe, expect, test, vi } from "vitest";
import z from "zod";
import testingConstants from "../../constants/testing-constants.js";
import { integrationServices, syncServices } from "../../services/index.js";
import type { ResolvedLucidConfig } from "../../types/config.js";
import { startTransaction } from "../../utils/services/transactions/index.js";
import type { AgentRunnerInstance } from "../agent/types.js";
import type DatabaseAdapter from "../db/adapter-base.js";
import { defineTable } from "../db/client/table/definition.js";
import type { DatabaseConnection } from "../db/types.js";
import createHttpServiceContext from "../http/utils/create-service-context.js";
import { translate } from "../i18n/index.js";
import passthroughKvAdapter from "../kv/adapters/passthrough.js";
import logger from "../logger/index.js";
import { ExternalScopes } from "../permission/external-scopes.js";
import type { QueueAdapterInstance } from "../queue/types.js";
import createLucidHost from "./create-lucid-host.js";
import handleHostRequest from "./handle-host-request.js";
import withResponseCleanup from "./with-response-cleanup.js";

const runtimeContext = {
	runtime: "test",
	compiled: false,
	buildModule: null,
	getConnectionInfo: () => ({}),
};

const runtimeWithNotice = {
	...runtimeContext,
	support: {
		notices: { databaseAdapter: [{ key: "test", message: "Test adapter" }] },
	},
};

type PluginMetadataRow = {
	payload: Record<string, unknown>;
};

const pluginMetadataTable = defineTable<PluginMetadataRow>("plugin_metadata", {
	columns: {
		payload: { type: "json" },
	},
});

const createFixture = () => {
	const connections: DatabaseConnection[] = [];
	const healthCheck = vi.fn(async () => ({ health: 1 }));
	const selectNoFrom = vi.fn(() => ({
		executeTakeFirstOrThrow: healthCheck,
	}));
	const connect = vi.fn(async (_env?: Record<string, unknown>) => {
		const client = {
			selectNoFrom,
			withPlugin: vi.fn(),
		};
		client.withPlugin.mockReturnValue(client);
		const connection = {
			client: client as unknown as DatabaseConnection["client"],
			destroy: vi.fn(async () => undefined),
		};
		connections.push(connection);
		return connection;
	});
	const adapter = new SqliteAdapter({ database: ":memory:" });
	adapter.adapter = "test";
	adapter.connect = connect as DatabaseAdapter["connect"];
	adapter.dropAllTables = vi.fn();
	adapter.inferSchema = vi.fn();
	const pluginInit = vi.fn(async () => ({
		data: undefined,
		error: undefined,
	}));

	return {
		adapter,
		connect,
		connections,
		definition: {
			runtime: {
				key: "test",
			},
			db: adapter,
			config: () => ({
				url: "http://localhost:6543",
				secrets: testingConstants.key,
				tables: [pluginMetadataTable],
				collections: [],
				plugins: [
					{
						key: "host-lifecycle-test",
						hooks: { init: pluginInit },
						configure: () => undefined,
					},
				],
			}),
		},
		healthCheck,
		pluginInit,
		selectNoFrom,
	};
};

describe("createLucidHost database ownership", () => {
	test("config and invocations share parsed env while fresh request bindings stay isolated", async () => {
		const fixture = createFixture();
		const transform = vi.fn((value: string) => Number(value));
		const envSchema = z.object({ PORT: z.string().transform(transform) });
		const binding = { fetch: vi.fn() };
		const rawEnv = { PORT: "6543", BINDING: binding };
		const config = vi.fn((env: Record<string, unknown>) => ({
			...fixture.definition.config(),
			brand: { name: String(env.PORT) },
		}));
		const host = await createLucidHost({
			definition: { ...fixture.definition, config },
			env: rawEnv,
			envSchema,
			runtimeContext,
			databaseScope: "invocation",
		});
		try {
			expect(config).toHaveBeenCalledWith(host.env);
			expect(host.config.brand.name).toBe("6543");
			const initial = await host
				.createInvocation({ env: rawEnv })
				.getServiceContext();
			const reused = await host
				.createInvocation({ env: host.env })
				.getServiceContext();
			expect(initial.env).toBe(host.env);
			expect(reused.env).toBe(host.env);
			expect(initial.env?.PORT).toBe(6543);
			expect(initial.env?.BINDING).toBe(binding);
			expect(transform).toHaveBeenCalledOnce();
			expect(rawEnv.PORT).toBe("6543");

			const nextBinding = { fetch: vi.fn() };
			const nextEnv = { PORT: "6544", BINDING: nextBinding };
			const taskEnv = host.resolveEnv(nextEnv);
			const next = await host
				.createInvocation({ env: nextEnv })
				.getServiceContext();
			const repeated = await host
				.createInvocation({ env: nextEnv })
				.getServiceContext();
			expect(next.env?.PORT).toBe(6544);
			expect(taskEnv).toBe(next.env);
			expect(next.env?.BINDING).toBe(nextBinding);
			expect(repeated.env).toBe(next.env);
			expect(transform).toHaveBeenCalledTimes(2);
			expect(initial.env?.BINDING).toBe(binding);
			expect(() => host.createInvocation({ env: { PORT: false } })).toThrow();
		} finally {
			await host.destroy();
		}
	});

	test("closes a connection that failed to bind and retries on the next use", async () => {
		const fixture = createFixture();
		const failed = await fixture.connect();
		vi.mocked(failed.client.withPlugin).mockImplementationOnce(() => {
			throw new Error("Failed to bind");
		});
		fixture.connect.mockResolvedValueOnce(failed);
		const host = await createLucidHost({
			definition: fixture.definition,
			runtimeContext,
			databaseScope: "runtime",
		});
		try {
			const invocation = host.createInvocation();
			await expect(invocation.getServiceContext()).rejects.toThrow(
				"Failed to bind",
			);
			expect(failed.destroy).toHaveBeenCalledOnce();
			await expect(invocation.getServiceContext()).resolves.toBeDefined();
		} finally {
			await host.destroy();
		}
		expect(failed.destroy).toHaveBeenCalledOnce();
		expect(fixture.connections[1]?.destroy).toHaveBeenCalledOnce();
	});

	test("creates and releases one database connection per invocation", async () => {
		const fixture = createFixture();
		const host = await createLucidHost({
			definition: fixture.definition,
			runtimeContext,
			databaseScope: "invocation",
		});
		expect(fixture.pluginInit).toHaveBeenCalledOnce();
		expect(fixture.connect).not.toHaveBeenCalled();
		expect(host.adapterKeys.database).toBe("test");
		expect(Object.keys(host.adapterKeys).sort()).toEqual([
			"captcha",
			"cdn",
			"database",
			"email",
			"kv",
			"mediaDelivery",
			"mediaStorage",
			"queue",
		]);

		const first = host.createInvocation();
		const second = host.createInvocation();

		const [firstContext, repeatedFirstContext, secondContext] =
			await Promise.all([
				first.getServiceContext(),
				first.getServiceContext(),
				second.getServiceContext(),
			]);

		expect(fixture.connect).toHaveBeenCalledTimes(2);
		expect(firstContext.db).toBe(repeatedFirstContext.db);
		expect(firstContext.db).not.toBe(secondContext.db);
		expect(
			firstContext.db.tables.resolve("plugin_metadata")?.columns.payload?.codec
				.name,
		).toBe("json");

		await Promise.all([first.destroy(), second.destroy()]);
		expect(fixture.connections[0]?.destroy).toHaveBeenCalledOnce();
		expect(fixture.connections[1]?.destroy).toHaveBeenCalledOnce();
		await host.destroy();
	});

	test("shares one database connection for a runtime-scoped host", async () => {
		const fixture = createFixture();
		const host = await createLucidHost({
			definition: fixture.definition,
			runtimeContext,
			databaseScope: "runtime",
		});
		const first = host.createInvocation();
		const second = host.createInvocation();

		const [firstContext, secondContext] = await Promise.all([
			first.getServiceContext(),
			second.getServiceContext(),
		]);
		await Promise.all([first.destroy(), second.destroy()]);

		expect(fixture.connect).toHaveBeenCalledOnce();
		expect(firstContext.db).toBe(secondContext.db);
		expect(fixture.connections[0]?.destroy).not.toHaveBeenCalled();

		await host.destroy();
		expect(fixture.connections[0]?.destroy).toHaveBeenCalledOnce();
	});

	test("releases abandoned and queued toolkit transactions only for the closing invocation", async () => {
		const host = await createLucidHost({
			definition: {
				...createFixture().definition,
				db: new SqliteAdapter({ database: ":memory:" }),
			},
			runtimeContext,
			databaseScope: "runtime",
		});
		try {
			const invocation = host.createInvocation();
			const toolkit = await invocation.getToolkit();
			const tx = await toolkit.startTransaction();
			await host.createInvocation().destroy();
			const child = await tx.startTransaction();
			const pending = expect(toolkit.startTransaction()).rejects.toThrow(
				"already closed",
			);
			await invocation.destroy();
			await pending;
			await expect(child.commit()).rejects.toThrow("no longer open");
			await expect(tx.commit()).rejects.toThrow("no longer open");
			await expect(toolkit.startTransaction()).rejects.toThrow(
				"already closed",
			);

			const next = await host.createInvocation().getToolkit();
			await using nextTx = await next.startTransaction();
			await nextTx.commit();
		} finally {
			await host.destroy();
		}
	});

	test("rolls back uncommitted HTTP writes after registered background work finishes", async () => {
		const resume = Promise.withResolvers<void>();
		const host = await createLucidHost({
			definition: {
				...createFixture().definition,
				db: new SqliteAdapter({ database: ":memory:" }),
			},
			runtimeContext,
			databaseScope: "runtime",
			http: {
				extensions: [
					{
						key: "http-transactions",
						phase: "afterSetup",
						register: (app) => {
							app.get("/write", async (c) => {
								const context = createHttpServiceContext(c);
								const tx = await startTransaction(context);
								await tx.context.db.kysely.executeQuery(
									CompiledQuery.raw("insert into writes values (1)"),
								);
								c.get("ctx")?.waitUntil(
									resume.promise.then(async () => {
										await tx.commit();
										const abandoned = await startTransaction(context);
										await abandoned.context.db.kysely.executeQuery(
											CompiledQuery.raw("insert into writes values (2)"),
										);
									}),
								);
								return c.text("ok");
							});
						},
					},
				],
			},
		});
		try {
			const invocation = host.createInvocation();
			const { db } = await invocation.getServiceContext();
			await db.kysely.executeQuery(
				CompiledQuery.raw("create table writes (id integer)"),
			);
			const response = await invocation.handle({
				request: new Request("http://localhost/write"),
			});
			expect(response.status).toBe(200);
			const closing = invocation.destroy();
			resume.resolve();
			await closing;
			const next = await host.createInvocation().getServiceContext();
			const result = await next.db.kysely.executeQuery(
				CompiledQuery.raw("select id from writes"),
			);
			expect(result.rows).toEqual([{ id: 1 }]);
		} finally {
			resume.resolve();
			await host.destroy();
		}
	});

	test.each(["runtime", "invocation"] as const)(
		"reports a failed %s database cleanup once",
		async (databaseScope) => {
			const fixture = createFixture();
			const host = await createLucidHost({
				definition: fixture.definition,
				runtimeContext,
				databaseScope,
			});
			const report = vi
				.spyOn(logger, "error")
				.mockImplementation(() => undefined);
			try {
				const invocation = host.createInvocation();
				await invocation.getServiceContext();
				const failure = new Error("Failed to close");
				const connection = fixture.connections[0];
				if (!connection) throw new Error("Missing database connection");
				vi.mocked(connection.destroy).mockRejectedValueOnce(failure);
				await invocation.destroy();
				await host.destroy();
				expect(connection.destroy).toHaveBeenCalledOnce();
				expect(report).toHaveBeenCalledWith(
					expect.objectContaining({
						event: "runtime.database.destroy.failed",
						error: failure,
						data: { adapter: fixture.adapter.adapter, scope: databaseScope },
					}),
				);
			} finally {
				report.mockRestore();
				await host.destroy();
			}
		},
	);

	test("releases the invocation when the response body is already locked", async () => {
		const fixture = createFixture();
		const response = new Response("body");
		const reader = response.body?.getReader();
		const host = await createLucidHost({
			definition: fixture.definition,
			runtimeContext,
			databaseScope: "invocation",
		});
		try {
			const invocation = host.createInvocation();
			await invocation.getServiceContext();
			vi.spyOn(invocation, "handle").mockResolvedValue(response);
			vi.spyOn(host, "createInvocation").mockReturnValue(invocation);
			await expect(
				handleHostRequest(host, {
					request: new Request("http://localhost/locked"),
				}),
			).rejects.toThrow(/locked/i);
			expect(fixture.connections[0]?.destroy).toHaveBeenCalledOnce();
		} finally {
			reader?.releaseLock();
			await host.destroy();
		}
	});

	test("uses and manages a queue adapter override", async () => {
		const fixture = createFixture();
		const queue: QueueAdapterInstance = {
			type: "queue-adapter",
			key: "host-owned",
			support: { delayedDelivery: true, maxDelayMs: null },
			lifecycle: {
				init: vi.fn(),
				destroy: vi.fn(),
			},
			publish: vi.fn(),
		};
		const host = await createLucidHost({
			definition: fixture.definition,
			runtimeContext,
			databaseScope: "runtime",
			adapterOverrides: { queue },
		});

		const context = await host.createInvocation().getServiceContext();

		expect(context.queue).toBe(queue);
		expect(host.adapterKeys.queue).toBe("host-owned");
		expect(queue.lifecycle?.init).toHaveBeenCalledOnce();

		await host.destroy();
		expect(queue.lifecycle?.destroy).toHaveBeenCalledOnce();
	});

	test.each([
		{ overridden: false, expected: "runtime" },
		{ overridden: true, expected: null },
	])(
		"uses the runtime's agent runner unless an override replaces it (overridden: $overridden)",
		async ({ overridden, expected }) => {
			const fixture = createFixture();
			const agentRunner: AgentRunnerInstance = {
				type: "agent-runner",
				key: "runtime",
				start: vi.fn(),
				watch: vi.fn(),
			};
			const host = await createLucidHost({
				definition: fixture.definition,
				runtimeContext,
				databaseScope: "runtime",
				adapterDefaults: { agentRunner },
				//* commands' task servers run agent runs in place
				adapterOverrides: overridden ? { agentRunner: null } : undefined,
			});

			const context = await host.createInvocation().getServiceContext();

			expect(context.agentRunner?.key ?? null).toBe(expected);

			await host.destroy();
		},
	);

	test("uses the host environment for a runtime-scoped connection", async () => {
		const fixture = createFixture();
		const hostEnv = { DATABASE_URL: "host" };
		const host = await createLucidHost({
			definition: fixture.definition,
			env: hostEnv,
			runtimeContext,
			databaseScope: "runtime",
		});
		const invocation = host.createInvocation({
			env: { DATABASE_URL: "invocation" },
		});

		await invocation.getToolkit();

		expect(fixture.connect).toHaveBeenCalledWith(hostEnv);
		await host.destroy();
	});

	test("destroys active invocations when the host is destroyed", async () => {
		const fixture = createFixture();
		const host = await createLucidHost({
			definition: fixture.definition,
			runtimeContext,
			databaseScope: "invocation",
		});
		const invocation = host.createInvocation();
		await invocation.getToolkit();

		await host.destroy();

		expect(fixture.connections[0]?.destroy).toHaveBeenCalledOnce();
		await expect(invocation.getToolkit()).rejects.toThrow(
			"Cannot use a Lucid host after it has been destroyed.",
		);
	});

	test.each(["primary", "content"] as const)(
		"releases host resources when a %s adapter check fails",
		async (role) => {
			const { definition } = createFixture();
			const destroy = vi.fn();
			const transport = { write: vi.fn(), destroy: vi.fn() };
			const warn = vi.spyOn(logger, "warn").mockImplementationOnce(() => {
				throw new Error(translate("server:test.startup"));
			});
			try {
				await expect(
					createLucidHost({
						definition: {
							...definition,
							config: () => ({ ...definition.config(), role }),
						},
						runtimeContext:
							role === "primary" ? runtimeWithNotice : runtimeContext,
						databaseScope: "runtime",
						logger: { transport },
						translationBundles: {
							en: { server: { "test.startup": "Startup failed" } },
						},
						adapterOverrides: {
							kv: {
								...passthroughKvAdapter(),
								local: true,
								lifecycle: { destroy },
							},
						},
					}),
				).rejects.toThrow("Startup failed");
				expect(destroy).toHaveBeenCalledOnce();
				expect(transport.destroy).toHaveBeenCalledOnce();
				expect(
					translate("server:test.startup", { defaultMessage: "Closed" }),
				).toBe("Closed");
			} finally {
				warn.mockRestore();
			}
		},
	);

	test("checks adapters before serving HTTP and shares route setup across concurrent requests", async () => {
		const fixture = createFixture();
		const register = vi
			.fn()
			.mockRejectedValueOnce(new Error("Failed to register"));
		const host = await createLucidHost({
			definition: fixture.definition,
			databaseScope: "invocation",
			runtimeContext: runtimeWithNotice,
			http: { extensions: [{ key: "test", phase: "afterRoutes", register }] },
		});
		try {
			expect(host.issues).toContainEqual(
				expect.objectContaining({ key: "test", level: "notice" }),
			);
			await host.createInvocation().getToolkit();
			expect(register).not.toHaveBeenCalled();

			const request = () =>
				host.createInvocation().handle({
					request: new Request("http://localhost/api/health"),
				});
			await expect(request()).rejects.toThrow("Failed to register");
			const responses = await Promise.all([request(), request()]);
			expect(responses.map((response) => response.status)).toEqual([200, 200]);
			expect(register).toHaveBeenCalledTimes(2);
		} finally {
			await host.destroy();
		}
	});

	test("preserves request binding descriptors when handling a request", async () => {
		const fixture = createFixture();
		const host = await createLucidHost({
			definition: fixture.definition,
			runtimeContext,
			databaseScope: "invocation",
			http: {
				extensions: [
					{
						key: "request-bindings-test",
						phase: "afterSetup",
						register: (app) => {
							app.get("/request-bindings", (context) =>
								context.text(
									String(
										(context.env as Record<string, unknown> | undefined)
											?.socket,
									),
								),
							);
						},
					},
				],
			},
		});
		const requestBindings = {};
		Object.defineProperty(requestBindings, "socket", {
			get: () => "node-socket",
		});
		const invocation = host.createInvocation();

		const response = await invocation.handle({
			request: new Request("http://localhost/request-bindings"),
			requestBindings,
		});

		expect(await response.text()).toBe("node-socket");
		await host.destroy();
	});

	test("registers fallback extensions after every other phase", async () => {
		const fixture = createFixture();
		const host = await createLucidHost({
			definition: fixture.definition,
			runtimeContext,
			databaseScope: "invocation",
			http: {
				extensions: [
					{
						key: "fallback-test",
						phase: "fallback",
						register: (app) => {
							app.get("/*", (context) => context.text("fallback"));
						},
					},
					{
						key: "after-setup-test",
						phase: "afterSetup",
						register: (app) => {
							app.use("/*", async (context, next) => {
								if (context.req.path === "/static.txt") {
									return context.text("static");
								}
								await next();
							});
						},
					},
				],
			},
		});
		const invocation = host.createInvocation();

		const [staticResponse, fallbackResponse] = await Promise.all([
			invocation.handle({
				request: new Request("http://localhost/static.txt"),
			}),
			invocation.handle({ request: new Request("http://localhost/about") }),
		]);

		expect(await staticResponse.text()).toBe("static");
		expect(await fallbackResponse.text()).toBe("fallback");
		await host.destroy();
	});

	test("reports healthy when the database is reachable", async () => {
		const fixture = createFixture();
		const host = await createLucidHost({
			definition: fixture.definition,
			runtimeContext,
			databaseScope: "runtime",
		});
		const invocation = host.createInvocation();

		const response = await invocation.handle({
			request: new Request("http://localhost/api/health"),
		});

		expect(response.status).toBe(200);
		expect(response.headers.get("Cache-Control")).toBe("no-store");
		expect(await response.json()).toEqual({ status: "ok" });
		expect(fixture.selectNoFrom).toHaveBeenCalledOnce();
		expect(fixture.healthCheck).toHaveBeenCalledOnce();
		await host.destroy();
	});

	test("stops waiting for a busy database when a health probe disconnects", async () => {
		const host = await createLucidHost({
			definition: {
				...createFixture().definition,
				db: new SqliteAdapter({ database: ":memory:" }),
			},
			runtimeContext,
			databaseScope: "runtime",
		});
		const invocation = host.createInvocation();
		const { db } = await invocation.getServiceContext();
		const tx = await db.kysely.startTransaction().execute();
		try {
			const select = vi.spyOn(db.kysely, "selectNoFrom");
			const controller = new AbortController();
			const probe = invocation.handle({
				request: new Request("http://localhost/api/health", {
					signal: controller.signal,
				}),
			});
			await vi.waitFor(() => expect(select).toHaveBeenCalled());
			controller.abort();
			expect((await probe).status).toBe(503);
		} finally {
			await tx.rollback().execute();
			await host.destroy();
		}
	});

	test("reports unhealthy when the database cannot be queried", async () => {
		const fixture = createFixture();
		fixture.healthCheck.mockRejectedValueOnce(
			new Error("Database unavailable"),
		);
		const host = await createLucidHost({
			definition: fixture.definition,
			runtimeContext,
			databaseScope: "runtime",
		});
		const invocation = host.createInvocation();

		const response = await invocation.handle({
			request: new Request("http://localhost/api/health"),
		});

		expect(response.status).toBe(503);
		expect(response.headers.get("Cache-Control")).toBe("no-store");
		expect(await response.json()).toEqual({ status: "unhealthy" });
		await host.destroy();
	});

	test("creates a host from already resolved runtime values", async () => {
		const fixture = createFixture();
		const sourceHost = await createLucidHost({
			definition: fixture.definition,
			runtimeContext,
			databaseScope: "runtime",
		});
		const host = await createLucidHost({
			config: sourceHost.config,
			translationStore: sourceHost.translationStore,
			runtimeContext,
			databaseScope: "runtime",
		});

		expect(host.config).toBe(sourceHost.config);
		expect(host.translationStore).toBe(sourceHost.translationStore);
		expect(fixture.pluginInit).toHaveBeenCalledOnce();

		await Promise.all([host.destroy(), sourceHost.destroy()]);
	});

	test("keeps the static adapter on processed config", async () => {
		const fixture = createFixture();
		const host = await createLucidHost({
			definition: fixture.definition,
			runtimeContext,
			databaseScope: "runtime",
		});

		expect((host.config as ResolvedLucidConfig).db).toBe(fixture.adapter);
		expect(host.config.tables).toEqual([pluginMetadataTable]);
		expect("client" in host.config.db).toBe(false);
		await host.destroy();
	});
});

describe("createLucidHost content role", () => {
	test("serves only health checks and the content API, which takes API keys only", async () => {
		const fixture = createFixture();
		const host = await createLucidHost({
			definition: {
				...fixture.definition,
				config: () => ({ ...fixture.definition.config(), role: "content" }),
			},
			runtimeContext,
			databaseScope: "runtime",
		});
		const invocation = host.createInvocation();

		const [health, auth, oauthMetadata, content] = await Promise.all([
			invocation.handle({
				request: new Request("http://localhost/api/health"),
			}),
			invocation.handle({
				request: new Request("http://localhost/api/v1/auth/csrf"),
			}),
			invocation.handle({
				request: new Request(
					"http://localhost/.well-known/oauth-authorization-server",
				),
			}),
			invocation.handle({
				request: new Request("http://localhost/api/v1/content/locales", {
					headers: { Authorization: "Bearer oauth-access-token" },
				}),
			}),
		]);

		expect(health.status).toBe(200);
		expect(auth.status).toBe(404);
		expect(oauthMetadata.status).toBe(404);
		expect(content.status).toBe(401);
		expect(content.headers.get("WWW-Authenticate")).toBeNull();
		expect(await content.json()).toMatchObject({
			message: "This deployment only accepts API keys.",
		});
		await host.destroy();
	});

	test("serves the content API from a read-only database, pausing last used writes", async () => {
		const directory = await mkdtemp(path.join(tmpdir(), "lucid-read-only-"));
		const database = path.join(directory, "db.sqlite");
		const runtime = { key: "test" };
		const config = () => ({
			url: "http://localhost:6543",
			secrets: testingConstants.key,
			collections: [],
			plugins: [],
		});

		const setup = new SqliteAdapter({ database });
		const connection = await setup.connect();
		await setup.migrateCoreToLatest(connection);
		await connection.destroy();

		const primary = await createLucidHost({
			definition: { runtime, db: new SqliteAdapter({ database }), config },
			runtimeContext,
			databaseScope: "runtime",
		});
		const context = await primary.createInvocation().getServiceContext();
		await syncServices.syncLocales(context);
		const integration = await integrationServices.createSingle(context, {
			name: "Website",
			expiry: "never",
			scopes: [ExternalScopes.LocalesRead],
			userId: null,
		});
		await primary.destroy();
		if (integration.error) throw new Error("Couldn't create the integration.");

		const warn = vi.spyOn(logger, "warn");
		const content = await createLucidHost({
			definition: {
				runtime,
				// SQLite's equivalent of read-only database credentials.
				db: new SqliteAdapter({
					database,
					onCreateConnection: async (connection) => {
						await connection.executeQuery(
							CompiledQuery.raw("PRAGMA query_only = ON"),
						);
					},
				}),
				config: () => ({ ...config(), role: "content" }),
			},
			runtimeContext,
			databaseScope: "runtime",
		});
		const invocation = content.createInvocation();
		const requestLocales = () =>
			invocation.handle({
				request: new Request("http://localhost/api/v1/content/locales", {
					headers: { "X-API-Key": integration.data.apiKey },
				}),
			});

		expect((await requestLocales()).status).toBe(200);
		await vi.waitFor(() => expect(warn).toHaveBeenCalledOnce());
		expect((await requestLocales()).status).toBe(200);
		expect(warn).toHaveBeenCalledOnce();

		warn.mockRestore();
		await content.destroy();
		await rm(directory, { recursive: true, force: true });
	});
});

describe("createLucidHost background work", () => {
	test("keeps SQLite and toolkit access alive after body cancellation until all background work settles", async () => {
		const fixture = createFixture();
		const adapter = new SqliteAdapter({ database: ":memory:" });
		const connect = adapter.connect.bind(adapter);
		let connection: DatabaseConnection | undefined;
		vi.spyOn(adapter, "connect").mockImplementation(async (env) => {
			connection = await connect(env);
			vi.spyOn(connection, "destroy");
			return connection;
		});
		const resumeFirst = Promise.withResolvers<void>();
		const resumeSecond = Promise.withResolvers<void>();
		const firstFinished = Promise.withResolvers<void>();
		const bodyCanceled = Promise.withResolvers<void>();
		const cleanupStarted = Promise.withResolvers<void>();
		const queryResults: number[] = [];
		let toolkitAvailable = false;
		const host = await createLucidHost({
			definition: { ...fixture.definition, db: adapter },
			runtimeContext,
			databaseScope: "invocation",
			http: {
				extensions: [
					{
						key: "background-lifecycle-test",
						phase: "afterSetup",
						register: (app) => {
							app.get("/background", (context) => {
								const executionContext = context.get("ctx");
								if (!executionContext) throw new Error("Missing context");
								const secondTask = resumeSecond.promise.then(async () => {
									const toolkit = await invocation.getToolkit();
									toolkitAvailable =
										typeof toolkit.collections.getSchema === "function";
									const services = await invocation.getServiceContext();
									const row = await services.db.kysely
										.selectNoFrom((expression) => expression.val(2).as("value"))
										.executeTakeFirstOrThrow();
									queryResults.push(row.value);
								});
								executionContext.waitUntil(
									resumeFirst.promise.then(async () => {
										const services = await invocation.getServiceContext();
										const row = await services.db.kysely
											.selectNoFrom((expression) =>
												expression.val(1).as("value"),
											)
											.executeTakeFirstOrThrow();
										queryResults.push(row.value);
										executionContext.waitUntil(secondTask);
										firstFinished.resolve();
									}),
								);
								return new Response(
									new ReadableStream<Uint8Array>({
										start: (controller) =>
											controller.enqueue(
												new TextEncoder().encode("data: open\n\n"),
											),
										cancel: () => bodyCanceled.resolve(),
									}),
									{ headers: { "Content-Type": "text/event-stream" } },
								);
							});
						},
					},
				],
			},
		});
		const invocation = host.createInvocation();
		try {
			const response = await withResponseCleanup(
				await invocation.handle({
					request: new Request("http://localhost/background"),
				}),
				() => {
					const destruction = invocation.destroy();
					cleanupStarted.resolve();
					return destruction;
				},
			);
			const cancellation = response.body?.cancel();
			await bodyCanceled.promise;
			await cleanupStarted.promise;
			expect(connection?.destroy).not.toHaveBeenCalled();
			await expect(
				invocation.handle({
					request: new Request("http://localhost/background"),
				}),
			).rejects.toThrow(
				"Cannot handle a request after a Lucid invocation has started closing.",
			);

			resumeFirst.resolve();
			await firstFinished.promise;
			expect(queryResults).toEqual([1]);
			expect(connection?.destroy).not.toHaveBeenCalled();

			resumeSecond.resolve();
			await cancellation;
			await invocation.destroy();
			expect(queryResults).toEqual([1, 2]);
			expect(toolkitAvailable).toBe(true);
			expect(connection?.destroy).toHaveBeenCalledOnce();
			await expect(invocation.getToolkit()).rejects.toThrow(
				"Cannot use a Lucid invocation after it has been destroyed.",
			);
		} finally {
			resumeFirst.resolve();
			resumeSecond.resolve();
			await host.destroy();
		}
	});

	test("forwards tracked work and preserves the platform context method receivers", async () => {
		const fixture = createFixture();
		const resume = Promise.withResolvers<void>();
		const platformContext = {
			waitUntil: vi.fn((_promise: Promise<unknown>) => undefined),
			passThroughOnException: vi.fn(),
			props: { platform: "worker" },
			exports: { binding: "service" },
		};
		const host = await createLucidHost({
			definition: fixture.definition,
			runtimeContext,
			databaseScope: "invocation",
			http: {
				extensions: [
					{
						key: "platform-context-test",
						phase: "afterSetup",
						register: (app) => {
							app.get("/background", (context) => {
								context.get("ctx")?.waitUntil(resume.promise);
								context.get("ctx")?.passThroughOnException?.();
								return context.json({
									propsPreserved:
										context.executionCtx.props === platformContext.props,
									exportsPreserved:
										context.executionCtx.exports === platformContext.exports,
								});
							});
						},
					},
				],
			},
		});
		const invocation = host.createInvocation();
		try {
			const response = await invocation.handle({
				request: new Request("http://localhost/background"),
				executionContext: platformContext,
			});
			expect(await response.json()).toEqual({
				propsPreserved: true,
				exportsPreserved: true,
			});
			// The first request keeps shared HTTP registration alive independently of its own background work.
			expect(platformContext.waitUntil).toHaveBeenCalledTimes(2);
			expect(platformContext.waitUntil.mock.contexts).toEqual([
				platformContext,
				platformContext,
			]);
			await platformContext.waitUntil.mock.calls[0]?.[0];
			expect(platformContext.passThroughOnException).toHaveBeenCalledOnce();
			expect(platformContext.passThroughOnException.mock.contexts[0]).toBe(
				platformContext,
			);
			const destruction = host.destroy();
			expect(fixture.connections[0]?.destroy).not.toHaveBeenCalled();
			await expect(invocation.getToolkit()).resolves.toBeDefined();
			resume.resolve();
			await destruction;
			await expect(
				platformContext.waitUntil.mock.calls[1]?.[0],
			).resolves.toBeUndefined();
			expect(fixture.connections[0]?.destroy).toHaveBeenCalledOnce();
		} finally {
			resume.resolve();
			await host.destroy();
		}
	});

	test("logs rejected background work and still releases invocation resources", async () => {
		const fixture = createFixture();
		const failure = new Error("Background task failed");
		const reportError = vi
			.spyOn(logger, "error")
			.mockImplementation(() => undefined);
		const host = await createLucidHost({
			definition: fixture.definition,
			runtimeContext,
			databaseScope: "invocation",
			http: {
				extensions: [
					{
						key: "background-error-test",
						phase: "afterSetup",
						register: (app) => {
							app.get("/background", (context) => {
								context.get("ctx")?.waitUntil(Promise.reject(failure));
								return context.text("ok");
							});
						},
					},
				],
			},
		});
		try {
			const invocation = host.createInvocation();
			await invocation.handle({
				request: new Request("http://localhost/background"),
			});
			await invocation.destroy();
			expect(reportError).toHaveBeenCalledWith(
				expect.objectContaining({
					event: "runtime.background-task.failed",
					error: failure,
				}),
			);
			expect(fixture.connections[0]?.destroy).toHaveBeenCalledOnce();
		} finally {
			await host.destroy();
			reportError.mockRestore();
		}
	});
});
