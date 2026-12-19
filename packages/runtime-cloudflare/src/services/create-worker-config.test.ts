import { expect, test } from "vitest";
import constants, {
	DEFAULT_COMPATIBILITY_DATE,
	REQUEST_SIGNAL_DEFAULT_DATE,
} from "../constants.js";
import createWorkerConfig from "./create-worker-config.js";
import resolveWorkerArtifacts from "./resolve-worker-artifacts.js";

const earlierDate = "2026-06-30";

test("exports a local Durable Object and binds a second Worker to the same database by name", () => {
	const database = {
		binding: "DB",
		exportName: "LucidSqlite",
		service: "LucidSqliteService",
	};
	const module = "@lucidcms/durable-sqlite/worker";
	const resolve = (source: { module: string } | { worker: string }) =>
		resolveWorkerArtifacts(
			[
				{
					type: constants.DURABLE_OBJECT_ARTIFACT_TYPE,
					custom: { ...database, ...source },
				},
			],
			undefined,
			"primary",
		);
	const config = {
		name: "cms",
		compatibilityDate: DEFAULT_COMPATIBILITY_DATE,
		entrypoint: "virtual:lucid/cloudflare-worker",
		role: "primary" as const,
		secrets: [],
	};
	const local = resolve({ module });
	const owner = createWorkerConfig({ ...config, options: local.options });
	expect(owner.exports.LucidSqlite).toEqual({
		type: "durable-object",
		storage: "sqlite",
	});
	expect(local.handlers.modules).toContain(module);
	expect(local.handlers.imports).toContain(
		`export { "LucidSqlite", "LucidSqliteService" } from "${module}"`,
	);
	expect(owner.exports.LucidSqliteService).toEqual({ type: "worker" });
	const remote = createWorkerConfig({
		...config,
		options: local.options,
		remote: true,
	});
	expect(remote.env?.DB).toEqual({
		type: "worker",
		worker: "cms",
		exportName: "LucidSqliteService",
		dev: { remote: true },
	});

	const external = resolve({ worker: config.name });
	const content = createWorkerConfig({
		...config,
		name: "site",
		role: "content",
		options: external.options,
	});
	expect(content.env?.DB).toEqual({
		type: "durable-object",
		worker: "cms",
		exportName: "LucidSqlite",
	});
	expect(content.env?.DB).toEqual(owner.env?.DB);
	expect(content.exports.LucidSqlite).toBeUndefined();
	expect(external.handlers.modules).not.toContain(module);
});

test("binds KV through the deployed Worker's entrypoint for --remote when the namespace has no ID", () => {
	const service = {
		exportName: "LucidKvService",
		module: "@lucidcms/cloudflare-kv/worker",
	};
	const resolve = (namespaceId?: string) =>
		resolveWorkerArtifacts(
			[
				{
					type: constants.BINDINGS_ARTIFACT_TYPE,
					custom: { bindings: { kv: { binding: "CACHE", service } } },
				},
			],
			namespaceId ? { bindings: { kv: { namespaceId } } } : undefined,
			"primary",
		);
	const { options, handlers } = resolve();
	const config = {
		name: "cms",
		compatibilityDate: DEFAULT_COMPATIBILITY_DATE,
		entrypoint: "virtual:lucid/cloudflare-worker",
		role: "primary" as const,
		secrets: [],
		options,
	};
	expect(handlers.modules).toContain(service.module);
	expect(handlers.imports).toContain(
		`export { "LucidKvService" } from "${service.module}";`,
	);

	const deployed = createWorkerConfig(config);
	expect(deployed.env?.CACHE).toEqual({ type: "kv" });
	expect(deployed.exports.LucidKvService).toEqual({ type: "worker" });

	const throughService = {
		type: "worker",
		worker: "cms",
		exportName: "LucidKvService",
		props: { binding: "CACHE" },
		dev: { remote: true },
	};
	expect(createWorkerConfig({ ...config, remote: true }).env?.CACHE).toEqual(
		throughService,
	);
	const declared = (binding: { type: "kv"; id?: string }) =>
		createWorkerConfig({
			...config,
			remote: true,
			worker: { env: { CACHE: binding } },
		}).env?.CACHE;
	expect(declared({ type: "kv" })).toEqual(throughService);

	expect(declared({ type: "kv", id: "declared-id" })).toEqual({
		type: "kv",
		id: "declared-id",
		dev: { remote: true },
	});
	expect(
		createWorkerConfig({
			...config,
			options: resolve("kv-id").options,
			remote: true,
		}).env?.CACHE,
	).toEqual({ type: "kv", id: "kv-id", dev: { remote: true } });
});

test("declares the entry, secrets, bindings, exports and triggers Lucid needs", () => {
	const config = createWorkerConfig({
		name: "my-site",
		compatibilityDate: DEFAULT_COMPATIBILITY_DATE,
		entrypoint: "virtual:lucid/cloudflare-worker",
		role: "primary",
		options: {
			bindings: {
				kv: { namespaceId: "kv-id" },
				queues: { queueName: "jobs", consumer: { maxBatchSize: 10 } },
				email: { allowedSenderAddresses: ["hello@example.com"] },
				consumers: { EMAIL_EVENTS: { consumer: { maxRetries: 5 } } },
			},
		},
		secrets: ["COOKIE_SECRET", "LUCID_KV"],
	});

	expect(config).toEqual({
		name: "my-site",
		compatibilityDate: DEFAULT_COMPATIBILITY_DATE,
		compatibilityFlags: ["nodejs_compat"],
		entrypoint: "virtual:lucid/cloudflare-worker",
		env: {
			COOKIE_SECRET: { type: "secret" },
			LUCID_KV: { type: "kv", id: "kv-id" },
			ASSETS: { type: "assets" },
			LUCID_AGENT_RUNS: {
				type: "durable-object",
				worker: "my-site",
				exportName: "LucidAgentRun",
			},
			LUCID_SCHEDULER: {
				type: "durable-object",
				worker: "my-site",
				exportName: "LucidScheduler",
			},
			LUCID_QUEUE: { type: "queue", name: "jobs" },
			LUCID_EMAIL: {
				type: "send-email",
				allowedSenderAddresses: ["hello@example.com"],
			},
			[constants.QUEUE_ROUTES_BINDING]: {
				type: "json",
				value: { jobs: "jobs", "my-site-email-events": "EMAIL_EVENTS" },
			},
		},
		exports: {
			LucidAgentRun: { type: "durable-object", storage: "sqlite" },
			LucidScheduler: { type: "durable-object", storage: "sqlite" },
			LucidSchedulerService: { type: "worker" },
			LucidTaskService: { type: "worker" },
		},
		triggers: [
			{ type: "queue", name: "jobs", maxBatchSize: 10 },
			{ type: "queue", name: "my-site-email-events", maxRetries: 5 },
		],
	});
});

test("leaves out the Worker's own bindings and flags, and binds its queue to the consumer", () => {
	const config = createWorkerConfig({
		name: "my-site",
		compatibilityDate: earlierDate,
		entrypoint: "virtual:lucid/cloudflare-worker",
		role: "primary",
		options: {
			bindings: { r2: true, queues: { consumer: { maxRetries: 0 } } },
		},
		secrets: ["COOKIE_SECRET"],
		worker: {
			compatibilityFlags: ["nodejs_compat"],
			env: {
				COOKIE_SECRET: { type: "secret" },
				LUCID_MEDIA_BUCKET: { type: "r2", name: "my-bucket" },
				LUCID_QUEUE: { type: "queue", name: "my-jobs" },
			},
		},
	});

	expect(config.compatibilityFlags).toEqual(["enable_request_signal"]);
	expect(Object.keys(config.env ?? {})).toEqual([
		"ASSETS",
		"LUCID_AGENT_RUNS",
		"LUCID_SCHEDULER",
		constants.QUEUE_ROUTES_BINDING,
	]);
	expect(config.env?.[constants.QUEUE_ROUTES_BINDING]).toEqual({
		type: "json",
		value: { "my-jobs": "jobs" },
	});
	expect(config.triggers).toContainEqual({
		type: "queue",
		name: "my-jobs",
		maxRetries: 0,
	});
});

test.each([
	{ when: "it's on by default", date: REQUEST_SIGNAL_DEFAULT_DATE, flags: [] },
	{
		when: "the Worker turns it off",
		date: earlierDate,
		flags: ["disable_request_signal"],
	},
])("leaves out the request signal flag when $when", ({ date, flags }) => {
	const config = createWorkerConfig({
		name: "my-site",
		compatibilityDate: date,
		entrypoint: "virtual:lucid/cloudflare-worker",
		role: "primary",
		secrets: [],
		worker: { compatibilityFlags: flags },
	});

	expect(config.compatibilityFlags).toEqual(["nodejs_compat"]);
});

test("connects the Worker's own declarations of Lucid's bindings for --remote, waking the deployed job scheduler", () => {
	const config = createWorkerConfig({
		name: "my-site",
		compatibilityDate: DEFAULT_COMPATIBILITY_DATE,
		entrypoint: "virtual:lucid/cloudflare-worker",
		role: "primary",
		options: { bindings: { kv: true, r2: true, email: true } },
		secrets: [],
		remote: true,
		worker: {
			env: {
				LUCID_KV: { type: "kv", id: "my-kv" },
				LUCID_MEDIA_BUCKET: { type: "r2", name: "my-bucket" },
				LUCID_EMAIL: { type: "send-email" },
				OTHER_KV: { type: "kv", id: "other" },
			},
		},
	});

	expect(config.env).toEqual({
		ASSETS: { type: "assets" },
		LUCID_AGENT_RUNS: expect.objectContaining({ type: "durable-object" }),
		LUCID_SCHEDULER: {
			type: "worker",
			worker: "my-site",
			exportName: "LucidSchedulerService",
			dev: { remote: true },
		},
		LUCID_KV: { type: "kv", id: "my-kv", dev: { remote: true } },
		LUCID_MEDIA_BUCKET: {
			type: "r2",
			name: "my-bucket",
			dev: { remote: true },
		},
		LUCID_EMAIL: { type: "send-email", dev: { remote: true } },
	});
	expect(config.exports).not.toHaveProperty("LucidScheduler");
	expect(config.exports.LucidSchedulerService).toEqual({ type: "worker" });
});

test("adds no trigger for the Worker's own schedules or queue consumers", () => {
	const config = createWorkerConfig({
		name: "my-site",
		compatibilityDate: DEFAULT_COMPATIBILITY_DATE,
		entrypoint: "virtual:lucid/cloudflare-worker",
		role: "primary",
		options: { bindings: { queues: { queueName: "my-jobs" } } },
		secrets: [],
		worker: {
			triggers: [
				{ type: "scheduled", schedule: "0 0 * * *" },
				{ type: "queue", name: "my-jobs", maxBatchSize: 1 },
			],
		},
	});

	expect(config.triggers).toEqual([]);
});

test("leaves out the scheduler and queue consumer for content role Workers", () => {
	const base = {
		name: "my-site",
		compatibilityDate: DEFAULT_COMPATIBILITY_DATE,
		entrypoint: "virtual:lucid/cloudflare-worker",
		role: "content" as const,
		options: { bindings: { queues: { queueName: "my-jobs" } } },
		secrets: [],
	};
	const config = createWorkerConfig(base);

	expect(config.triggers).toEqual([]);
	expect(config.env?.LUCID_QUEUE).toEqual({ type: "queue", name: "my-jobs" });
	expect(config.env).not.toHaveProperty("LUCID_SCHEDULER");
	expect(config.exports).not.toHaveProperty("LucidScheduler");
	expect(config.exports).not.toHaveProperty("LucidSchedulerService");
	expect(createWorkerConfig({ ...base, remote: true }).env).not.toHaveProperty(
		"LUCID_SCHEDULER",
	);
});

test("binds a deployed or --remote content role Worker to the scheduler of the primary Worker it names", () => {
	const base = {
		name: "my-site-content",
		compatibilityDate: DEFAULT_COMPATIBILITY_DATE,
		entrypoint: "virtual:lucid/cloudflare-worker",
		role: "content" as const,
		options: { primaryWorker: "my-site" },
		secrets: [],
	};

	const deployed = createWorkerConfig({ ...base, deploy: true });
	expect(deployed.env?.LUCID_SCHEDULER).toEqual({
		type: "durable-object",
		worker: "my-site",
		exportName: "LucidScheduler",
	});
	expect(deployed.exports).not.toHaveProperty("LucidScheduler");

	expect(createWorkerConfig(base).env).not.toHaveProperty("LUCID_SCHEDULER");

	const remote = createWorkerConfig({ ...base, remote: true });
	expect(remote.env?.LUCID_SCHEDULER).toEqual({
		type: "worker",
		worker: "my-site",
		exportName: "LucidSchedulerService",
		dev: { remote: true },
	});
	expect(remote.exports).not.toHaveProperty("LucidSchedulerService");
});

test("rejects a content role Worker that declares Lucid's queue consumer", () => {
	expect(() =>
		createWorkerConfig({
			name: "my-site",
			compatibilityDate: DEFAULT_COMPATIBILITY_DATE,
			entrypoint: "virtual:lucid/cloudflare-worker",
			role: "content",
			options: { bindings: { queues: { queueName: "my-jobs" } } },
			secrets: [],
			worker: { triggers: [{ type: "queue", name: "my-jobs" }] },
		}),
	).toThrow('Remove the "my-jobs" queue consumer');
	expect(() =>
		createWorkerConfig({
			name: "my-site",
			compatibilityDate: DEFAULT_COMPATIBILITY_DATE,
			entrypoint: "virtual:lucid/cloudflare-worker",
			role: "content",
			options: { bindings: { consumers: { EVENTS: { queueName: "events" } } } },
			secrets: [],
			worker: { triggers: [{ type: "queue", name: "events" }] },
		}),
	).toThrow('Remove the "events" queue consumer');
});

test("rejects queues the Worker couldn't route", () => {
	const base = {
		name: "my-site",
		compatibilityDate: DEFAULT_COMPATIBILITY_DATE,
		entrypoint: "virtual:lucid/cloudflare-worker",
		role: "primary" as const,
		secrets: [],
	};

	expect(() =>
		createWorkerConfig({
			...base,
			options: {
				bindings: {
					queues: { queueName: "jobs" },
					consumers: { EVENTS: { queueName: "jobs" } },
				},
			},
		}),
	).toThrow('The "jobs" queue is used by both jobs and EVENTS.');
	expect(() =>
		createWorkerConfig({
			...base,
			options: { bindings: { queues: true } },
			worker: {
				env: { [constants.QUEUE_ROUTES_BINDING]: { type: "json", value: {} } },
			},
		}),
	).toThrow("is reserved for Lucid's queue routing");
	expect(() =>
		createWorkerConfig({
			...base,
			options: {
				bindings: { queues: true, email: constants.QUEUE_ROUTES_BINDING },
			},
		}),
	).toThrow("is reserved for Lucid's queue routing");
});

test("leaves out Lucid's Durable Objects and scheduler service when the Worker declares them", () => {
	const config = createWorkerConfig({
		name: "my-site",
		compatibilityDate: DEFAULT_COMPATIBILITY_DATE,
		entrypoint: "virtual:lucid/cloudflare-worker",
		role: "primary",
		secrets: [],
		worker: {
			env: {
				LUCID_AGENT_RUNS: {
					type: "durable-object",
					worker: "my-site",
					exportName: "LucidAgentRun",
				},
				LUCID_SCHEDULER: {
					type: "durable-object",
					worker: "my-site",
					exportName: "LucidScheduler",
				},
			},
			exports: {
				LucidAgentRun: { type: "durable-object", storage: "sqlite" },
				LucidScheduler: { type: "durable-object", storage: "sqlite" },
				LucidSchedulerService: { type: "worker" },
			},
		},
	});

	expect(config.env).toEqual({ ASSETS: { type: "assets" } });
	expect(config.exports).toEqual({ LucidTaskService: { type: "worker" } });
});

test("refuses a job scheduler the Worker declares itself under --remote, as it would run locally against the deployed resources", () => {
	const base = {
		name: "my-site",
		compatibilityDate: DEFAULT_COMPATIBILITY_DATE,
		entrypoint: "virtual:lucid/cloudflare-worker",
		role: "primary" as const,
		secrets: [],
		remote: true,
	};

	expect(() =>
		createWorkerConfig({
			...base,
			worker: {
				env: {
					LUCID_SCHEDULER: {
						type: "durable-object",
						worker: "my-site",
						exportName: "LucidScheduler",
					},
				},
			},
		}),
	).toThrow('Cannot connect "LUCID_SCHEDULER" with --remote');
	expect(() =>
		createWorkerConfig({
			...base,
			worker: {
				exports: {
					LucidScheduler: { type: "durable-object", storage: "sqlite" },
				},
			},
		}),
	).toThrow('Cannot connect "LUCID_SCHEDULER" with --remote');
});

test("binds the deployed Worker's task service only for a command's task server under --remote", () => {
	const base = {
		name: "my-site",
		compatibilityDate: DEFAULT_COMPATIBILITY_DATE,
		entrypoint: "virtual:lucid/cloudflare-worker",
		role: "primary" as const,
		secrets: [],
	};
	const taskServer = createWorkerConfig({
		...base,
		remote: true,
		taskServer: true,
	});

	expect(taskServer.env?.LUCID_TASKS).toEqual({
		type: "worker",
		worker: "my-site",
		exportName: "LucidTaskService",
		dev: { remote: true },
	});
	expect(taskServer.exports?.LucidTaskService).toEqual({ type: "worker" });
	expect(createWorkerConfig({ ...base, remote: true }).env).not.toHaveProperty(
		"LUCID_TASKS",
	);
	expect(
		createWorkerConfig({ ...base, taskServer: true }).env,
	).not.toHaveProperty("LUCID_TASKS");
	const content = createWorkerConfig({
		...base,
		role: "content",
		remote: true,
		taskServer: true,
	});
	expect(content.env).not.toHaveProperty("LUCID_TASKS");
	expect(content.exports).not.toHaveProperty("LucidTaskService");
});

test("turns on Workers Cache with the cache option, keeping the Worker's other cache settings", () => {
	const base = {
		name: "my-site",
		compatibilityDate: DEFAULT_COMPATIBILITY_DATE,
		entrypoint: "virtual:lucid/cloudflare-worker",
		role: "primary",
		secrets: [],
		worker: { cache: { enabled: false, crossVersionCache: true } },
	} satisfies Parameters<typeof createWorkerConfig>[0];

	expect(
		createWorkerConfig({ ...base, options: { cache: true } }).cache,
	).toEqual({ enabled: true, crossVersionCache: true });
	expect(createWorkerConfig(base)).not.toHaveProperty("cache");
});

test("connects local writes to the deployed cache only under --remote with caching enabled", () => {
	const base = {
		name: "my-site",
		compatibilityDate: DEFAULT_COMPATIBILITY_DATE,
		entrypoint: "virtual:lucid/cloudflare-worker",
		role: "primary",
		secrets: [],
	} satisfies Parameters<typeof createWorkerConfig>[0];
	const options = { cache: true };

	expect(
		createWorkerConfig({ ...base, options, remote: true }).env
			?.LUCID_WORKERS_CACHE,
	).toEqual({ type: "worker", worker: "my-site", dev: { remote: true } });
	expect(createWorkerConfig({ ...base, remote: true }).env).not.toHaveProperty(
		"LUCID_WORKERS_CACHE",
	);
	expect(createWorkerConfig({ ...base, options }).env).not.toHaveProperty(
		"LUCID_WORKERS_CACHE",
	);
});

test("rejects the cache option on content role Workers", () => {
	expect(() =>
		createWorkerConfig({
			name: "my-site",
			compatibilityDate: DEFAULT_COMPATIBILITY_DATE,
			entrypoint: "virtual:lucid/cloudflare-worker",
			role: "content",
			options: { cache: true },
			secrets: [],
		}),
	).toThrow("isn't supported on content Workers");
});
