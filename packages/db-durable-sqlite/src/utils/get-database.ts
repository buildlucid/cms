import { logger } from "@lucidcms/core";
import { logScopes } from "@lucidcms/core/extension";
import type { EnvironmentVariables } from "@lucidcms/core/types";
import { ADAPTER_KEY } from "../constants.js";
import type {
	DurableSqliteDatabase,
	DurableSqlitePlacement,
} from "../types.js";
import type { LucidSqlite } from "../worker.js";

/** `LucidSqliteService` through a service binding, which applies the placement to its Worker's namespace and returns a disposable RPC handle. */
type DatabaseService = {
	fetch: unknown;
	getByName(
		name: string,
		placement: DurableSqlitePlacement,
	): Promise<DurableSqliteDatabase & Disposable>;
};

type DatabaseBinding = DurableObjectNamespace<LucidSqlite> | DatabaseService;

const isDatabaseBinding = (value: unknown): value is DatabaseBinding =>
	((typeof value === "object" && value !== null) ||
		typeof value === "function") &&
	"getByName" in value &&
	typeof value.getByName === "function";

/**
 * Resolves the database from a Worker binding or its exported Durable Object namespace, in the placement's jurisdiction
 * and location. Local workerd has no jurisdictions, so there it uses the plain namespace and warns once per logger.
 */
const getDatabase = async (
	env: EnvironmentVariables,
	binding: string,
	name: string,
	placement: DurableSqlitePlacement,
): Promise<DurableSqliteDatabase & Partial<Disposable>> => {
	const target = Object.hasOwn(env, binding) ? env[binding] : undefined;
	if (!isDatabaseBinding(target)) {
		throw new Error(
			`Expected a Cloudflare Durable Object namespace at "${binding}".`,
		);
	}
	//* A service binding answers `in` for any RPC method, so only its `fetch` tells it from a namespace
	if ("fetch" in target) return target.getByName(name, placement);

	let namespace = target;
	if (placement.jurisdiction) {
		try {
			namespace = target.jurisdiction(placement.jurisdiction);
		} catch (error) {
			//* Local workerd has no jurisdictions. The warning shows in a deployed Worker's logs if one ever lands here
			if (
				!(error instanceof Error) ||
				!error.message.endsWith("not implemented in workerd.")
			) {
				throw error;
			}
			logger.warn({
				dedupeKey: "jurisdiction-ignored",
				owner: ADAPTER_KEY,
				scope: logScopes.config,
				message:
					"Ignored the Durable SQLite jurisdiction because this runtime has no jurisdictions. This is expected only in local development, and the data isn't restricted to the jurisdiction.",
				data: { jurisdiction: placement.jurisdiction },
			});
		}
	}
	return namespace.getByName(name, { locationHint: placement.locationHint });
};

export default getDatabase;
