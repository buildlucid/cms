import packageJson from "../package.json" with { type: "json" };
import type {
	CloudflareBindingsArtifact,
	CloudflareDurableObjectArtifact,
	CloudflareWorkerHandlerArtifact,
	HostedBindings,
} from "./types.js";

export const ADAPTER_KEY = "cloudflare";

export const PACKAGE_INFO = {
	name: packageJson.name,
	version: packageJson.version,
};
export const DEFAULT_KV_BINDING = "LUCID_KV";
export const DEFAULT_R2_BINDING = "LUCID_MEDIA_BUCKET";
export const DEFAULT_QUEUE_BINDING = "LUCID_QUEUE";
export const DEFAULT_IMAGES_BINDING = "LUCID_IMAGES";
export const DEFAULT_EMAIL_BINDING = "LUCID_EMAIL";
/** The binding to the private service Lucid Hosting gives each site. Sites hosted elsewhere have none. */
export const PLATFORM_BINDING = "LUCID_PLATFORM" satisfies keyof HostedBindings;
/** The binding to a hosted site's database, which a private task replaces with the database it was given. */
export const HOSTED_DATABASE_BINDING =
	"LUCID_DB" satisfies keyof HostedBindings;
/** The agent runner the Cloudflare runtime supplies, which executes each run in a Durable Object. */
export const AGENT_RUNNER_KEY = "cloudflare-durable-object";
/** The Durable Object binding that executes agent runs, one object per run. */
export const AGENT_RUNS_BINDING = "LUCID_AGENT_RUNS";
/** The Worker entry's export name for the agent run Durable Object class. */
export const AGENT_RUN_EXPORT = "LucidAgentRun";
/** The binding that reaches Lucid's job scheduler: its Durable Object namespace, one object per Worker, or under `--remote` the deployed Worker's scheduler service. */
export const SCHEDULER_BINDING = "LUCID_SCHEDULER";
/** The Worker entry's export name for the job scheduler Durable Object class. */
export const SCHEDULER_EXPORT = "LucidScheduler";
/** The Worker entry's export name for the private entrypoint through which `--remote` writes wake the deployed job scheduler. */
export const SCHEDULER_SERVICE_EXPORT = "LucidSchedulerService";
/** The Worker entry's export name for the private entrypoint that runs Lucid's tasks in the deployed Worker. */
export const TASK_SERVICE_EXPORT = "LucidTaskService";
/** The service binding through which a command's task server runs tasks in the deployed Worker under `--remote`. */
export const TASKS_BINDING = "LUCID_TASKS";
/** The service binding for writes under `--remote` to purge the deployed Worker's cache. */
export const CACHE_BINDING = "LUCID_WORKERS_CACHE";
/**
 * Numbers the last content change in the generation that a trusted dispatcher passes in its props. Workers Cache keys
 * a stored response by its props but not its headers, so in a header it doesn't end every response.
 */
export const CONTENT_CHANGE_HEADER = "Lucid-Content-Change";
/** Latest Cloudflare compatibility date validated against this runtime. */
export const DEFAULT_COMPATIBILITY_DATE = "2026-12-08";
/** The compatibility date from which a request's signal aborts when its client disconnects. Earlier dates need `enable_request_signal`. */
export const REQUEST_SIGNAL_DEFAULT_DATE = "2026-11-17";

export default {
	DURABLE_OBJECT_ARTIFACT_TYPE:
		"cloudflare:durable-object" satisfies CloudflareDurableObjectArtifact["type"],
	WORKER_HANDLER_ARTIFACT_TYPE:
		"cloudflare:worker-handler" satisfies CloudflareWorkerHandlerArtifact["type"],
	BINDINGS_ARTIFACT_TYPE:
		"cloudflare:bindings" satisfies CloudflareBindingsArtifact["type"],
	/** The project's Worker config, which the Cloudflare Vite plugin, and a host's Cloudflare adapter, read. */
	CONFIG_FILE: "cloudflare.config.ts",
	ASSETS_BINDING: "ASSETS",
	/** The JSON binding that maps Lucid's queues to their routes. */
	QUEUE_ROUTES_BINDING: "LUCID_QUEUE_ROUTES",
	/** The route of Lucid's jobs queue. */
	JOBS_QUEUE_ROUTE: "jobs",
	/** The name of the one job scheduler Durable Object each Worker reaches. */
	SCHEDULER_OBJECT_NAME: "scheduler",
	/** The Worker entry `withLucid` names, which the hosted plugins serve around the host's Worker, or a custom one in its `entry` query. */
	HOSTED_WORKER_ENTRY: "virtual:lucid/hosted-worker",
	/** Local Explorer path for browsing dev bindings. */
	LOCAL_EXPLORER_PATH: "/cdn-cgi/local/explorer",
	/** Local Explorer hosts in addition to `*.localhost`. */
	LOCALHOST_HOSTNAMES: new Set<string>(["localhost", "127.0.0.1", "[::1]"]),
	/** Public hostname suffix for Quick Tunnels. */
	QUICK_TUNNEL_DOMAIN: "trycloudflare.com",
} as const;
