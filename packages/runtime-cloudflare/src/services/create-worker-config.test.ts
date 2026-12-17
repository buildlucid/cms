import { expect, test } from "vitest";
import constants, {
	DEFAULT_COMPATIBILITY_DATE,
	REQUEST_SIGNAL_DEFAULT_DATE,
} from "../constants.js";
import createWorkerConfig from "./create-worker-config.js";
import resolveWorkerArtifacts from "./resolve-worker-artifacts.js";

/** A compatibility date that needs the request signal flag. */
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
			// Lucid's own binding wins over a secret of the same name.
			LUCID_KV: { type: "kv", id: "kv-id" },
			ASSETS: { type: "assets" },
			LUCID_AGENT_RUNS: {
				type: "durable-object",
				worker: "my-site",
				exportName: "LucidAgentRuns",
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
			LucidAgentRuns: { type: "durable-object", storage: "sqlite" },
		},
		triggers: [
			{ type: "scheduled", schedule: constants.JOB_SCHEDULER_CRON },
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

test("connects the Worker's own declarations of Lucid's bindings for --remote", () => {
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
		LUCID_KV: { type: "kv", id: "my-kv", dev: { remote: true } },
		LUCID_MEDIA_BUCKET: {
			type: "r2",
			name: "my-bucket",
			dev: { remote: true },
		},
		LUCID_EMAIL: { type: "send-email", dev: { remote: true } },
	});
});

test("leaves out triggers the Worker declares itself", () => {
	const config = createWorkerConfig({
		name: "my-site",
		compatibilityDate: DEFAULT_COMPATIBILITY_DATE,
		entrypoint: "virtual:lucid/cloudflare-worker",
		role: "primary",
		options: { bindings: { queues: { queueName: "my-jobs" } } },
		secrets: [],
		worker: {
			triggers: [
				{ type: "scheduled", schedule: constants.JOB_SCHEDULER_CRON },
				{ type: "queue", name: "my-jobs", maxBatchSize: 1 },
			],
		},
	});

	expect(config.triggers).toEqual([]);
});

test("leaves out the scheduler and queue consumer for content role Workers", () => {
	const config = createWorkerConfig({
		name: "my-site",
		compatibilityDate: DEFAULT_COMPATIBILITY_DATE,
		entrypoint: "virtual:lucid/cloudflare-worker",
		role: "content",
		options: { bindings: { queues: { queueName: "my-jobs" } } },
		secrets: [],
	});

	expect(config.triggers).toEqual([]);
	expect(config.env?.LUCID_QUEUE).toEqual({ type: "queue", name: "my-jobs" });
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

test("leaves out the agent run Durable Object when the Worker declares it", () => {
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
					exportName: "LucidAgentRuns",
				},
			},
			exports: {
				LucidAgentRuns: { type: "durable-object", storage: "sqlite" },
			},
		},
	});

	expect(config.env).toEqual({ ASSETS: { type: "assets" } });
	expect(config.exports).toEqual({});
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
