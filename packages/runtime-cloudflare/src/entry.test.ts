import {
	createLucidHost,
	handleHostRequest,
	handleRemoteTask,
} from "@lucidcms/core/runtime";
import type { LucidBuild } from "@lucidcms/core/types";
import { expect, test, vi } from "vitest";
import constants from "./constants.js";
import {
	createHostedWorker,
	createWorker,
	LucidSchedulerService,
} from "./entry.js";
import { createHostedLucid } from "./hosted.js";
import {
	getSharedCacheMark,
	SHARED_CACHE_MARK_HEADER,
} from "./services/shared-cache-mark.js";
import workersCache from "./services/workers-cache.js";
import workersScheduler from "./services/workers-scheduler.js";

const cache = vi.hoisted((): { purge?: () => void } => ({ purge: vi.fn() }));
vi.mock("cloudflare:workers", () => ({
	env: {},
	cache,
	DurableObject: class {},
	WorkerEntrypoint: class {
		constructor(
			protected ctx: unknown,
			protected env: unknown,
		) {}
	},
}));
vi.mock("@lucidcms/core/runtime", async (importOriginal) => {
	const actual =
		await importOriginal<typeof import("@lucidcms/core/runtime")>();
	return {
		...actual,
		createLucidHost: vi.fn(actual.createLucidHost),
		handleHostRequest: vi.fn(async () => new Response("site")),
		handleRemoteTask: vi.fn(async () => new Response("task")),
	};
});

const createBuild = (
	runtime: LucidBuild["host"]["definition"]["runtime"] = vi.fn<
		() => Promise<never>
	>(),
): LucidBuild => ({
	id: "build-1",
	host: {
		definition: {
			runtime,
			db: { adapter: "test", resolve: vi.fn() },
			config: vi.fn(),
		},
		meta: {},
		translationBundles: {},
	},
	pluginModules: {},
	resources: { migrations: [], seeds: [] },
});

test("concurrent events share startup and can retry it after failure", async () => {
	const failure = new Error("Failed to start");
	const runtime = vi.fn(async () => {
		throw failure;
	});
	const { worker } = createWorker(createBuild(runtime));
	const pending: Promise<unknown>[] = [];
	const ctx = { waitUntil: (task: Promise<unknown>) => pending.push(task) };
	const env = {};
	const request = new Request("https://example.com/api/health");
	const first = worker.fetch(request, env, ctx);
	const second = worker.fetch(request, env, ctx);
	const results = await Promise.allSettled([first, second, ...pending]);
	expect(results).toHaveLength(3);
	for (const result of results) {
		expect(result).toEqual({ status: "rejected", reason: failure });
	}
	expect(runtime).toHaveBeenCalledOnce();

	await expect(worker.fetch(request, env, ctx)).rejects.toThrow(failure);
	expect(runtime).toHaveBeenCalledTimes(2);
});

test("runs tasks through the private task service only, never the deployed Worker's public fetch", async () => {
	const host = { destroy: vi.fn() };
	vi.mocked(createLucidHost).mockResolvedValueOnce(host as never);
	const { worker, taskService } = createWorker(createBuild());
	const env = {};
	const ctx = { waitUntil: vi.fn() };
	const request = () =>
		new Request("https://example.com/__lucid/tasks/migrate", {
			method: "POST",
			body: "{}",
		});

	const site = await worker.fetch(request(), env, ctx);
	expect(await site.text()).toBe("site");
	expect(handleHostRequest).toHaveBeenCalledOnce();
	expect(handleRemoteTask).not.toHaveBeenCalled();

	const task = await new taskService(ctx as never, env as never).fetch(
		request(),
	);
	expect(await task.text()).toBe("task");
	const [props] = vi.mocked(handleRemoteTask).mock.calls[0] ?? [];
	expect(props?.env).toBe(env);
	await expect(props?.getHost()).resolves.toBe(host);
});

test("the private scheduler service only wakes the Worker's scheduler object", async () => {
	const wake = vi.fn(async () => 60_000);
	const env = {
		LUCID_SCHEDULER: {
			idFromName: (name: string) => name,
			get: () => ({ wake }),
		},
	};
	const service = new LucidSchedulerService({ waitUntil: vi.fn() }, env);

	await expect(service.wake()).resolves.toBe(60_000);
	expect(wake).toHaveBeenCalledOnce();
	expect("ensure" in service).toBe(false);
});

const schedulerObjects = { idFromName: (name: string) => name, get: vi.fn() };
const schedulerService = { wake: vi.fn() };

test.each([
	{
		server: "a deployed Worker",
		dev: undefined,
		binding: schedulerObjects,
		wakes: true,
	},
	{ server: "lucidcms dev", dev: {}, binding: schedulerObjects, wakes: true },
	{
		server: "a command's task server",
		dev: { taskServer: true },
		binding: schedulerObjects,
		wakes: false,
	},
	{
		server: "lucidcms dev --remote",
		dev: {},
		binding: schedulerService,
		wakes: true,
	},
	{
		server: "a command's task server under --remote",
		dev: { taskServer: true },
		binding: schedulerService,
		wakes: true,
	},
])(
	"writes in $server wake the job scheduler: $wakes",
	async ({ dev, binding, wakes }) => {
		vi.mocked(createLucidHost).mockResolvedValueOnce({} as never);
		const { taskService } = createWorker({
			...createBuild(),
			dev: dev && { token: "task-token", handleTask: vi.fn(), ...dev },
		});
		const env = { LUCID_SCHEDULER: binding };

		await new taskService({ waitUntil: vi.fn() } as never, env as never).fetch(
			new Request("https://example.com/__lucid/tasks/migrate", {
				method: "POST",
				body: "{}",
			}),
		);
		await vi.mocked(handleRemoteTask).mock.lastCall?.[0].getHost();

		const [options] = vi.mocked(createLucidHost).mock.lastCall ?? [];
		expect(options?.runtimeContext.scheduler).toBe(
			wakes ? workersScheduler : undefined,
		);
	},
);

test("a dev task responds only once the wakes its writes sent have finished", async () => {
	let finish = () => {};
	const settle = vi.spyOn(workersScheduler, "settle").mockImplementationOnce(
		() =>
			new Promise<void>((resolve) => {
				finish = resolve;
			}),
	);
	const { worker } = createWorker({
		...createBuild(),
		dev: {
			token: "task-token",
			taskServer: true,
			handleTask: vi.fn(async () => new Response("task")),
		},
	});

	let responded = false;
	const response = worker
		.fetch(
			new Request("https://example.com/__lucid/tasks/plugin", {
				method: "POST",
				body: "{}",
			}),
			{},
			{ waitUntil: vi.fn() },
		)
		.then((task) => {
			responded = true;
			return task;
		});
	await vi.waitFor(() => expect(settle).toHaveBeenCalledOnce());
	expect(responded).toBe(false);

	finish();
	expect(await (await response).text()).toBe("task");
});

test("the host Worker's requests start the job scheduler, except commands' tasks", async () => {
	const ensure = vi.fn(async () => {});
	const env = {
		LUCID_SCHEDULER: {
			idFromName: (name: string) => name,
			get: () => ({ ensure }),
		},
	};
	const ctx = { waitUntil: vi.fn() };
	const dev = { token: "task-token" };
	const worker = createHostedWorker(
		{
			build: { id: "build-1", dev },
			withPlatform: (_: unknown, run: () => unknown) => run(),
		} as never,
		{ fetch: () => new Response("page") },
	);

	await worker.fetch(
		new Request("https://example.com/__lucid/tasks/migrate", {
			method: "POST",
			headers: { "x-lucid-task-token": dev.token },
		}),
		env,
		ctx,
	);
	expect(ensure).not.toHaveBeenCalled();

	const page = await worker.fetch(
		new Request("https://example.com/blog"),
		env,
		ctx,
	);
	expect(await page.text()).toBe("page");
	expect(ensure).toHaveBeenCalledOnce();
});

test("passes the host Worker's other events, such as its cron schedules, through untouched", () => {
	const hostWorker = { fetch: () => new Response(), scheduled: vi.fn() };
	const worker = createHostedWorker(
		{ createInvocation: vi.fn() } as never,
		hostWorker,
	);

	expect(worker.scheduled).toBe(hostWorker.scheduled);
});

test("keeps the host Worker's own queues on its own queue handler", async () => {
	const handled: unknown[] = [];
	const lucidQueue = vi.fn(async () => undefined);
	const hostWorker = {
		fetch: () => new Response(),
		queue(batch: unknown) {
			this.handle(batch);
		},
		handle(batch: unknown) {
			handled.push(batch);
		},
	};
	const worker = createHostedWorker(
		{
			createInvocation: async () => ({ destroy: async () => undefined }),
		} as never,
		hostWorker,
		{ queue: lucidQueue },
	);
	const env = {
		[constants.QUEUE_ROUTES_BINDING]: { "my-site-lucid-queue": "jobs" },
	};
	const ctx = { waitUntil: vi.fn() };
	const lucidBatch = { queue: "my-site-lucid-queue", retryAll: vi.fn() };
	const hostBatch = { queue: "imports", retryAll: vi.fn() };

	await worker.queue?.(lucidBatch, env, ctx);
	await worker.queue?.(hostBatch, env, ctx);

	expect(lucidQueue).toHaveBeenCalledOnce();
	expect(lucidQueue).toHaveBeenCalledWith(
		expect.objectContaining({ event: lucidBatch }),
	);
	expect(handled).toEqual([hostBatch]);
});

test("a preview without a purge API leaves ISR on KV", async () => {
	const { worker } = createWorker(createBuild(), {}, { cache: true });
	vi.mocked(createLucidHost).mockResolvedValueOnce({} as never);
	const purge = cache.purge;
	delete cache.purge;
	try {
		const response = await worker.fetch(
			new Request("https://example.com/listing"),
			{},
			{ waitUntil: vi.fn() },
		);
		expect(response.headers.get("Cloudflare-CDN-Cache-Control")).toBe(
			"no-store",
		);
		expect(
			vi.mocked(createLucidHost).mock.lastCall?.[0].runtimeContext.sharedCache,
		).toBeUndefined();
	} finally {
		cache.purge = purge;
	}
});

test("the framework owns its page policy and only Lucid can mark forwarded media as public", async () => {
	const policy = "Cloudflare-CDN-Cache-Control";
	const lifetime = "public, max-age=60";
	const lucid = createHostedLucid(createBuild(), { cache: true });
	vi.mocked(createLucidHost).mockResolvedValueOnce({} as never);
	vi.mocked(handleHostRequest)
		.mockResolvedValueOnce(
			new Response("media", {
				headers: {
					[policy]: lifetime,
					[SHARED_CACHE_MARK_HEADER]: getSharedCacheMark(),
				},
			}),
		)
		.mockResolvedValueOnce(
			new Response("account", { headers: { [policy]: lifetime } }),
		);

	const worker = createHostedWorker(lucid, {
		fetch(request: Request) {
			const { pathname } = new URL(request.url);
			if (pathname === "/page") {
				return new Response("page", { headers: { [policy]: lifetime } });
			}
			if (pathname === "/other") return new Response("other");
			return lucid.handle(request);
		},
	});
	const fetchHeaders = async (path: string) =>
		(
			await worker.fetch(
				new Request(`https://cms.example.com${path}`),
				{},
				{ waitUntil: vi.fn() },
			)
		).headers;
	const media = await fetchHeaders("/cdn/image");
	expect(media.has(SHARED_CACHE_MARK_HEADER)).toBe(false);
	expect(media.get(policy)).toBe(lifetime);
	expect(
		vi.mocked(createLucidHost).mock.lastCall?.[0].runtimeContext.sharedCache,
	).toBe(workersCache);
	expect(worker.lucidPurgeCache).toBeTypeOf("function");
	expect((await fetchHeaders("/api/account")).get(policy)).toBe("no-store");
	expect((await fetchHeaders("/other")).get(policy)).toBe("no-store");
	expect((await fetchHeaders("/page")).get(policy)).toBe(lifetime);
	expect((await fetchHeaders("/page?preview=")).get(policy)).toBe("no-store");
});

test("remote host commands refuse a local task binding before running any task", async () => {
	const handleTask = vi.fn(async () => new Response("ran"));
	const local = createHostedLucid(
		{
			...createBuild(),
			dev: { taskServer: true, token: "token", handleTask },
		},
		{ remote: true },
	);
	const deployed = createHostedLucid(createBuild());
	const request = () =>
		new Request("https://example.com/__lucid/tasks/plugin", {
			method: "POST",
			headers: { "x-lucid-task-token": "token" },
		});
	const command = (target: typeof local) => {
		const env = {
			LUCID_TASKS: {
				fetch: (probe: Request) => {
					expect(["GET", "HEAD"]).not.toContain(probe.method);
					return target.handleTask(probe, { env: {} });
				},
			},
		};
		return local.withPlatform({ env }, () => local.handle(request()));
	};
	const rejected = await command(local);
	expect(rejected.status).toBe(503);
	expect(await rejected.text()).toContain("remoteBindings");
	expect(handleTask).not.toHaveBeenCalled();

	const accepted = await command(deployed);
	expect(await accepted.text()).toBe("ran");
	expect(handleTask).toHaveBeenCalledWith(
		expect.objectContaining({ forward: expect.any(Function) }),
	);
});

test("a render opt-out wins over late cache headers on that request alone", async () => {
	const build = createBuild();
	build.host.meta.host = "astro";
	const lucid = createHostedLucid(build, { cache: true, hostPageCache: true });
	const worker = createHostedWorker(lucid, {
		fetch(request) {
			if (new URL(request.url).pathname === "/partial") {
				lucid.pageCache?.disable();
			}
			return new Response("page", {
				headers: {
					"Cloudflare-CDN-Cache-Control": "public, max-age=600",
					"Cache-Tag": "astro-path:/blog",
				},
			});
		},
	});
	const [partial, complete] = await Promise.all(
		["partial", "complete"].map((path) =>
			worker.fetch(
				new Request(`https://example.com/${path}`),
				{},
				{ waitUntil: vi.fn() },
			),
		),
	);
	expect(partial?.headers.get("Cloudflare-CDN-Cache-Control")).toBe("no-store");
	expect(partial?.headers.has("Cache-Tag")).toBe(false);
	expect(complete?.headers.get("Cloudflare-CDN-Cache-Control")).toBe(
		"public, max-age=600",
	);
});

test("deployed pages and remote commands agree on the host to purge", async () => {
	const options = { cache: true, hostPageCache: true };
	const build = createBuild();
	build.host.meta.host = "astro";
	const lucid = createHostedLucid(build, options);
	expect(lucid.pageCache?.tags(["content-media"])).toEqual([
		"lucid:all",
		"lucid:astro",
		"lucid:content-media",
	]);

	const dev = createHostedLucid(
		{
			...build,
			dev: { taskServer: true, token: "test", handleTask: vi.fn() },
		},
		options,
	);
	expect(dev.pageCache).toBeUndefined();
	for (const target of [lucid, dev]) {
		vi.mocked(createLucidHost).mockResolvedValueOnce({} as never);
		await target.withPlatform({ env: { LUCID_WORKERS_CACHE: {} } }, () =>
			target.handle(new Request("https://example.com/api/health")),
		);
		expect(
			vi.mocked(createLucidHost).mock.lastCall?.[0].runtimeContext,
		).toMatchObject({
			host: "astro",
			hostPageCache: true,
		});
	}
});

test("a managed deployment starts the scheduler without serving a page", async () => {
	const ensure = vi.fn(async () => {});
	const env = {
		LUCID_PLATFORM: {},
		LUCID_SCHEDULER: {
			idFromName: (name: string) => name,
			get: () => ({ ensure }),
		},
	};
	const { worker } = createWorker(createBuild());

	const response = await worker.fetch(
		new Request("https://lucid/", { method: "POST" }),
		env,
		{
			waitUntil: vi.fn(),
			props: { lucid: "scheduler" },
		},
	);
	expect(response.status).toBe(204);
	expect(ensure).toHaveBeenCalledOnce();
});

test("only a managed dispatch can provide a task database, scoped to that invocation", async () => {
	const handleTask = vi.fn(async () => new Response("task"));
	const fetch = vi.fn(() => new Response("site"));
	const worker = createHostedWorker(
		{
			build: { id: "1" },
			handleTask,
			withPlatform: (_: unknown, run: () => unknown) => run(),
		} as never,
		{ fetch },
	);
	const request = () =>
		new Request("https://lucid/__lucid/tasks/migrate?lucid=task", {
			method: "POST",
			headers: { "x-lucid-task": "true" },
		});
	const env = { LUCID_PLATFORM: {}, LUCID_DB: { name: "site" } };
	const database = { name: "deployment" };
	const ctx = { waitUntil: vi.fn(), props: { lucid: "task", database } };

	await worker.fetch(request(), env, { waitUntil: vi.fn() });
	await worker.fetch(request(), {}, ctx);
	expect(fetch).toHaveBeenCalledTimes(2);
	expect(handleTask).not.toHaveBeenCalled();

	const invalid = await worker.fetch(request(), env, {
		...ctx,
		props: { lucid: "task" },
	});
	expect(invalid.status).toBe(404);

	const task = request();
	await worker.fetch(task, env, ctx);
	expect(handleTask).toHaveBeenCalledExactlyOnceWith(task, {
		env: { ...env, LUCID_DB: database },
		ctx,
	});
	expect(env.LUCID_DB.name).toBe("site");
});
