import type { WorkerConfig } from "@cloudflare/config";
import type {
	PluginConfig,
	WorkerConfig as ParsedWorkerConfig,
} from "@cloudflare/vite-plugin";
import type {
	AgentRunStart,
	AgentRunWatch,
	EnvironmentVariables,
	HostedLucid,
	LucidBuild,
	LucidErrorData,
	LucidInvocation,
	MediaStorageUsage,
	RuntimeAdapter,
	RuntimeArtifactCustom,
} from "@lucidcms/core/types";

/** The Worker execution context passed to event handlers. */
export type CloudflareExecutionContext = {
	/** Private metadata supplied by the calling Worker on a dispatch. */
	readonly props?: unknown;
	waitUntil(promise: Promise<unknown>): void;
	passThroughOnException?: () => void;
};

/** The Worker event Lucid runs in: its bindings and, outside prerenders, its execution context. */
export type CloudflarePlatform = {
	env: EnvironmentVariables;
	ctx?: CloudflareExecutionContext;
	/** The host forwarded this request to Lucid, so only Lucid may approve its response for caching. */
	forwarded?: boolean;
	/** A partial render must stay uncached even if the framework adds a public cache policy. */
	skipPageCache?: boolean;
};

/** Lucid inside a host's Worker, which also runs the Worker's own events with the event's bindings. */
export type CloudflareHostedLucid = Omit<HostedLucid, "createInvocation"> & {
	/** Whether Lucid enabled Workers Cache in this deployment. */
	cache: boolean;
	/** Creates an invocation for a Worker event, or for the host's current request when no event is given. */
	createInvocation(platform?: CloudflarePlatform): Promise<LucidInvocation>;
	/** Runs a task the host Worker's private task service received, in that Worker event. */
	handleTask(request: Request, platform: CloudflarePlatform): Promise<Response>;
	/** Runs the host's handling of a request with its Worker event, which Lucid reads when the host passes a request on. */
	withPlatform<Result>(platform: CloudflarePlatform, run: () => Result): Result;
	/** The build Lucid runs, for the job scheduler object and the host Worker's `fetch`. */
	build: Pick<LucidBuild, "id" | "dev">;
};

/** Cloudflare queue batch fields used by the router. */
export type QueueBatch = {
	queue: string;
	retryAll(): void;
};

/** Handles a Worker event, such as `queue`, with a Lucid invocation that lasts for the event. */
export type CloudflareWorkerHandler<Event = unknown> = (props: {
	event: Event;
	env: EnvironmentVariables;
	ctx: CloudflareExecutionContext;
	invocation: LucidInvocation;
}) => Promise<void>;

/** The RPC methods of the Durable Object that executes an agent run, which the Worker's agent runner calls. */
export type AgentRunObjectStub = {
	/** Opens the run's live stream, schedules execution through an alarm and returns its initial cursor. */
	start(input: AgentRunStart): Promise<string>;
	/** Streams the run's events as newline-delimited `AgentRunWatchLine` JSON. */
	watch(
		input: Pick<AgentRunWatch, "runId" | "cursor">,
	): Promise<ReadableStream<Uint8Array>>;
};

/** The Durable Object namespace bound as `LUCID_AGENT_RUNS`. */
export type AgentRunNamespace = {
	idFromName(name: string): unknown;
	get(id: unknown): AgentRunObjectStub;
};

/** The Worker's private task service, which a command's task server reaches through a service binding under `--remote`. */
export type TaskServiceStub = {
	fetch(request: Request): Promise<Response>;
};

/** Runs a task request in the Worker event that received it. */
export type TaskHandler = (
	request: Request,
	env: EnvironmentVariables,
	ctx: CloudflareExecutionContext,
) => Promise<Response>;

/** The RPC methods of the Durable Object that runs Lucid's job scheduler, which the Worker calls. */
export type SchedulerObjectStub = {
	/**
	 * Has a tick start by the next minute, after a write that may have added work, and returns the
	 * time in milliseconds before which writes need no other wake. It is the current time while a
	 * tick runs, as that tick picks the next alarm when it ends.
	 */
	wake(): Promise<number>;
	/**
	 * Has a tick start by the next minute when no alarm is set, or when the object runs a build other
	 * than the one that last planned, such as after a deploy.
	 */
	ensure(): Promise<void>;
};

/** The Durable Object namespace bound as `LUCID_SCHEDULER`. */
export type SchedulerNamespace = {
	idFromName(name: string): unknown;
	get(id: unknown): SchedulerObjectStub;
};

/** The Worker's private scheduler service, which `--remote` binds as `LUCID_SCHEDULER` so writes wake the deployed scheduler. */
export type SchedulerServiceStub = Pick<SchedulerObjectStub, "wake">;

/** The private service Lucid Hosting binds to each site's Worker as `LUCID_PLATFORM`. Sites hosted elsewhere have none. */
export type HostedPlatform = {
	/** Whether the site may run background work now. */
	isActive(): Promise<boolean>;
	/** The database size the site's plan allows. */
	databaseLimitBytes(): Promise<number>;
	/** The media the site stores and the most its plan allows. */
	mediaUsage(): Promise<MediaStorageUsage>;
};

/** The binding names Lucid Hosting reserves in a site's Worker. */
export type HostedBindings = {
	LUCID_PLATFORM: HostedPlatform;
	/** The site's database, in place of the namespace the Durable Object SQLite adapter binds. */
	LUCID_DB: unknown;
};

/** One line of a watched run: an event with its stream cursor, or the error that ended the watch. */
export type AgentRunWatchLine =
	| { event: Parameters<AgentRunWatch["emit"]>[0]; id?: string }
	| { error: LucidErrorData };

/** Declares a Worker event handler provided by a plugin. */
export type CloudflareWorkerHandlerArtifact = RuntimeArtifactCustom<{
	/** The Worker event, such as `queue`. Lucid handles `fetch`. */
	event: string;
	/** Module whose default export is a `CloudflareWorkerHandler`. */
	module: string;
	/** Queue handler route. Use `jobs` for Lucid jobs or a name from `consumers`. */
	queue?: string;
}> & {
	type: "cloudflare:worker-handler";
};

/** Binds a SQLite-backed Durable Object exported by a module in this Worker or by another Worker. */
export type CloudflareDurableObjectArtifact = RuntimeArtifactCustom<
	{
		binding: string;
		exportName: string;
		/** Named Worker entrypoint providing access to the deployed namespace for --remote. */
		service?: string;
	} & ({ module: string; worker?: never } | { worker: string; module?: never })
> & {
	type: "cloudflare:durable-object";
};

/** Declares the Cloudflare bindings an adapter or plugin needs. */
export type CloudflareBindingsArtifact = RuntimeArtifactCustom<{
	bindings?: CloudflareBindingsOptions;
}> & {
	type: "cloudflare:bindings";
};

/** Worker, binding and local server settings accepted by cloudflare(). */
export type CloudflareRuntimeOptions = {
	/** Where the Cloudflare Vite plugin keeps local binding data for commands, dev and preview. */
	persistState?: PluginConfig["persistState"];
	/** Local Worker debugger port. Set to false when running several Workers without a debugger. */
	inspectorPort?: PluginConfig["inspectorPort"];
	/**
	 * HTTP listener settings, as Node's `server` takes them. On Cloudflare they only apply locally, to
	 * `lucidcms dev` and `lucidcms preview`, and a deployed Worker ignores them.
	 */
	server?: {
		/** TCP port on which to listen. */
		port?: number;
		/** Network interface or hostname to bind. */
		hostname?: string;
	};
	/**
	 * Explicit Cloudflare bindings Lucid should declare for the Worker.
	 * Cloudflare-aware plugins and adapters can also provide these automatically.
	 */
	bindings?: CloudflareBindingsOptions;
	/**
	 * Enables Workers Cache for public media and eligible Site pages on the primary Worker.
	 * Framework hosts such as Astro control caching for their own pages.
	 */
	cache?: boolean;
	/**
	 * The primary Worker's name, for a content Worker. Its writes then wake the primary Worker's job
	 * scheduler. Deploy the primary Worker first. Ignored by a primary Worker.
	 */
	primaryWorker?: string;
	/**
	 * Worker settings. `name` and `compatibilityDate` apply when the project has no `cloudflare.config.ts`, which sets its
	 * own otherwise.
	 */
	worker?: {
		/** The Worker's name. Defaults to the package name or project directory name. */
		name?: string;
		/** Defaults to Lucid's tested Cloudflare compatibility date. */
		compatibilityDate?: string;
		/** Compatibility flags the Worker needs besides `nodejs_compat`, which Lucid always adds. */
		compatibilityFlags?: string[];
	};
};

/** A named Worker entrypoint that a module exports, which Lucid exports from the Worker's entry. */
export type CloudflareServiceEntrypoint = {
	exportName: string;
	module: string;
};

export type CloudflareKvNamespaceBindingOptions = {
	binding?: string;
	/** The KV namespace's ID. */
	namespaceId?: string;
	/**
	 * An entrypoint that answers the binding's calls on the Worker, reading the binding's name from `ctx.props.binding`.
	 * KV bindings name a namespace only by its ID, so without one `--remote` binds this entrypoint on the deployed Worker.
	 * The Cloudflare KV plugin sets it.
	 */
	service?: CloudflareServiceEntrypoint;
};

export type CloudflareR2BucketBindingOptions = {
	binding?: string;
	bucketName?: string;
};

export type CloudflareQueueBindingOptions = {
	/** Cloudflare Queue binding name. */
	binding?: string;
	/** Queue name. Defaults to a name derived from the worker and binding. */
	queueName?: string;
	/** Queue consumer options. */
	consumer?: {
		/** Maximum messages Cloudflare delivers in one batch. */
		maxBatchSize?: number;
		/** Maximum delivery retries managed by Cloudflare. */
		maxRetries?: number;
		/** Maximum concurrent Cloudflare consumer invocations. */
		maxConcurrency?: number;
	};
};

/** Options for a queue the Worker consumes without a producer binding. */
export type CloudflareQueueConsumerOptions = Pick<
	CloudflareQueueBindingOptions,
	"queueName" | "consumer"
>;

export type CloudflareImagesBindingOptions = {
	binding?: string;
};

export type CloudflareEmailBindingOptions = {
	/** Send Email binding name. */
	binding?: string;
	/** Restricts the binding to these sender addresses. */
	allowedSenderAddresses?: string[];
};

export type CloudflareBindingsOptions = {
	kv?: true | string | CloudflareKvNamespaceBindingOptions;
	r2?: true | string | CloudflareR2BucketBindingOptions;
	queues?: true | string | CloudflareQueueBindingOptions;
	images?: true | string | CloudflareImagesBindingOptions;
	email?: true | string | CloudflareEmailBindingOptions;
	/** Consumer-only queues. Queue names default to `<worker name>-<consumer name>`. */
	consumers?: Record<string, CloudflareQueueConsumerOptions>;
};

export type CloudflareRuntimeOptionsFactory = (
	env: EnvironmentVariables,
) => CloudflareRuntimeOptions | Promise<CloudflareRuntimeOptions>;

export type CloudflareRuntimeOptionsValue =
	| CloudflareRuntimeOptions
	| CloudflareRuntimeOptionsFactory;

export type CloudflareRuntimeAdapter = RuntimeAdapter & {
	getOptions: () => CloudflareRuntimeOptions | undefined;
	resolveOptions: (env: EnvironmentVariables) => Promise<void>;
};

/** The Worker's own settings, from `cloudflare.config.ts` or the Cloudflare plugin's defaults. */
export type DeclaredWorkerConfig = Pick<
	WorkerConfig,
	"env" | "compatibilityFlags" | "triggers" | "cache"
> & {
	exports?: Record<string, unknown>;
};

/** Lucid's Worker settings, which `mergeWorkerConfig` combines with the Worker's own. */
export type LucidWorkerConfig = Omit<
	ParsedWorkerConfig,
	"env" | "exports" | "triggers"
> & {
	env: NonNullable<ParsedWorkerConfig["env"]>;
	exports: Record<
		string,
		{ type: "durable-object"; storage: "sqlite" } | { type: "worker" }
	>;
	triggers: NonNullable<ParsedWorkerConfig["triggers"]>;
};
