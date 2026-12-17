import type { EnvironmentVariables } from "@lucidcms/core/types";
import type { DurableSqliteDatabase } from "../types.js";

/** The namespace returns a stub directly. A Worker service returns a disposable RPC handle to it. */
type DatabaseBinding = {
	getByName(
		name: string,
	): DurableSqliteDatabase | Promise<DurableSqliteDatabase & Disposable>;
};

const isDatabaseBinding = (value: unknown): value is DatabaseBinding =>
	((typeof value === "object" && value !== null) ||
		typeof value === "function") &&
	"getByName" in value &&
	typeof value.getByName === "function";

/** Resolves the database from a Worker binding or its exported Durable Object namespace. */
const getDatabase = async (
	env: EnvironmentVariables,
	binding: string,
	name: string,
): Promise<DurableSqliteDatabase & Partial<Disposable>> => {
	const namespace = Object.hasOwn(env, binding) ? env[binding] : undefined;
	if (!isDatabaseBinding(namespace)) {
		throw new Error(
			`Expected a Cloudflare Durable Object namespace at "${binding}".`,
		);
	}
	return namespace.getByName(name);
};

export default getDatabase;
