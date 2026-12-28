import type { RuntimeTaskPath } from "@lucidcms/core/types";
import { DurableObject, WorkerEntrypoint } from "cloudflare:workers";
import { DEFAULT_DATABASE } from "./constants.js";
import PlatformCache, { type CacheSnapshot } from "./lib/platform-cache.js";
import PlatformSession from "./lib/platform-session.js";
import type { DurableSqlitePlacement, PlatformSite } from "./types.js";

export type { PlatformSite } from "./types.js";

const STATE = "lucid:site";
const STATUSES = ["active", "maintenance", "suspended"] as const;
const TASKS: ReadonlySet<string> = new Set<RuntimeTaskPath>([
	"/__lucid/tasks/migrate",
	"/__lucid/tasks/migrate:status",
	"/__lucid/tasks/users:setup-link",
]);

type Status = (typeof STATUSES)[number];
type SiteState = {
	status: Status;
	generation: number;
	assignment: PlatformSite;
};
type Grant = PlatformSite & { maintenanceGeneration?: number };
type Bindings = {
	LUCID_DATABASES: DurableObjectNamespace<LucidPlatformDatabase>;
	LUCID_SITES: DispatchNamespace;
};

/** Resolves a trusted site assignment in the platform's namespace, including on first creation. */
export const getPlatformDatabase = (
	env: Pick<Bindings, "LUCID_DATABASES">,
	{ site, jurisdiction, locationHint }: PlatformSite,
) => {
	if (typeof site !== "string" || !/^[a-z0-9][a-z0-9-]*$/.test(site)) {
		throw new Error("Invalid platform site.");
	}

	const namespace =
		jurisdiction === undefined
			? env.LUCID_DATABASES
			: env.LUCID_DATABASES.jurisdiction(jurisdiction);
	return namespace.getByName(site, { locationHint });
};

/** Bind this entrypoint with platform-supplied props. The tenant cannot select an object or change its placement. */
export class LucidPlatformService extends WorkerEntrypoint<Bindings, Grant> {
	isActive() {
		return getPlatformDatabase(this.env, this.ctx.props).isActive();
	}

	getByName(name: string, placement: DurableSqlitePlacement) {
		const site = this.ctx.props;
		if (
			name !== DEFAULT_DATABASE ||
			(placement.jurisdiction !== undefined &&
				placement.jurisdiction !== site.jurisdiction) ||
			(placement.locationHint !== undefined &&
				placement.locationHint !== site.locationHint)
		) {
			throw new Error("Database outside the assigned site.");
		}

		return getPlatformDatabase(this.env, site).open(site.maintenanceGeneration);
	}
}

/** Platform-only object. Bind its namespace to the dispatcher, never to a tenant. */
export class LucidPlatformDatabase extends DurableObject<Bindings> {
	readonly #cache = new PlatformCache(this.ctx.storage);

	#state() {
		return this.ctx.storage.kv.get<SiteState>(STATE);
	}

	/** Provisions a site or changes its availability. Repeating the same transition is safe. */
	setStatus(site: PlatformSite, status: Status) {
		if (
			!this.ctx.id.equals(getPlatformDatabase(this.env, site).id) ||
			!STATUSES.includes(status)
		) {
			throw new Error("Invalid platform site or status.");
		}

		const current = this.#state();
		if (current?.status === status) return;

		if (status === "active") this.#cache.reset();
		this.ctx.storage.kv.put(STATE, {
			assignment: site,
			status,
			generation: (current?.generation ?? 0) + 1,
		} satisfies SiteState);
	}

	isActive() {
		return this.#state()?.status === "active";
	}

	/** Read with the current route before dispatch. A paused site cannot serve cached responses. */
	cacheGeneration() {
		if (!this.isActive()) return null;
		return this.#cache.generation();
	}

	/** Changes only when any stored response could be out of date, unlike `cacheGeneration`. Key them by this. */
	contentGeneration() {
		if (!this.isActive()) return null;
		return this.#cache.contentGeneration();
	}

	/**
	 * Numbers the last content change in this generation, or the last one to any of the cache tags. A stored
	 * response is out of date when one of its tags changed after the response was rendered. Pass tags without
	 * the `lucid:` they have in a `Cache-Tag` header, as an unknown tag counts as never changed.
	 */
	lastContentChange(tags?: string[]) {
		if (!this.isActive()) return null;
		return this.#cache.lastContentChange(tags);
	}

	/** Use a fixed, platform-owned reader covering every input to a managed response. Return null from the reader to fall back to the site generation. */
	protected scopedCacheGeneration(read: CacheSnapshot) {
		if (!this.isActive()) return null;
		return this.#cache.scopedGeneration(read);
	}

	/** Capture a recovery point after suspending the site and draining external writers. */
	async checkpoint() {
		const state = this.#state();
		if (state?.status !== "suspended") {
			throw new Error("Suspend the site before taking a checkpoint.");
		}

		const bookmark = await this.ctx.storage.getCurrentBookmark();
		if (state.generation !== this.#state()?.generation) {
			throw new Error("Site changed during checkpoint.");
		}

		return {
			assignment: state.assignment,
			bookmark,
			databaseSize: this.ctx.storage.sql.databaseSize,
		};
	}

	/** Issues a revocable SQL handle. An open storage transaction finishes before a status change can run. */
	open(maintenanceGeneration?: number) {
		const state = this.#state();
		const allowed =
			maintenanceGeneration === undefined
				? state?.status === "active"
				: state?.status === "maintenance" &&
					state.generation === maintenanceGeneration;
		if (!allowed || !state) throw new Error("Site database unavailable.");

		return new PlatformSession(() => {
			if (state.generation !== this.#state()?.generation) {
				throw new Error("Site database access expired.");
			}
			return this.ctx.storage;
		}, this.#cache);
	}

	/** Runs the tenant near storage without opening a transaction or exposing the namespace. */
	override fetch(request: Request) {
		const state = this.#state();
		if (state?.status !== "active") {
			return new Response(null, {
				status: 503,
				headers: { "Cache-Control": "private, no-store" },
			});
		}
		return this.env.LUCID_SITES.get(state.assignment.site).fetch(request);
	}

	/** Private deployment operation. Only a maintenance invocation can connect while traffic is paused. */
	runTask(request: Request) {
		if (
			request.method !== "POST" ||
			!TASKS.has(new URL(request.url).pathname)
		) {
			return new Response(null, { status: 404 });
		}

		const state = this.#state();
		if (!state || state.status === "suspended") {
			return new Response(null, {
				status: 503,
				headers: { "Cache-Control": "private, no-store" },
			});
		}

		const { LucidPlatformService } = this.ctx.exports as {
			LucidPlatformService: LoopbackServiceStub<LucidPlatformService>;
		};
		const database = LucidPlatformService({
			props: {
				...state.assignment,
				maintenanceGeneration:
					state.status === "maintenance" ? state.generation : undefined,
			},
		});
		return this.env.LUCID_SITES.get(state.assignment.site, {
			props: { lucid: "task", database },
		}).fetch(request);
	}

	/** Starts the deployed scheduler even when no public request reaches the site. */
	ensureScheduler() {
		const state = this.#state();
		if (state?.status !== "active") {
			return new Response(null, {
				status: 503,
				headers: { "Cache-Control": "private, no-store" },
			});
		}
		return this.env.LUCID_SITES.get(state.assignment.site, {
			props: { lucid: "scheduler" },
		}).fetch("https://lucid/", { method: "POST" });
	}
}
