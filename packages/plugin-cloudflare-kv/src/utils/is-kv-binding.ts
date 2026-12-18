import type { KvBinding } from "../types.js";

/**
 * Checks for the calls the adapter makes, and for `getWithMetadata`, which a KV namespace has and an
 * R2 bucket, with the same four calls, doesn't. A service binding answers `in` and `typeof` for any
 * method name, so it passes too.
 */
const isKvBinding = (value: unknown): value is KvBinding =>
	typeof value === "object" &&
	value !== null &&
	"get" in value &&
	typeof value.get === "function" &&
	"getWithMetadata" in value &&
	typeof value.getWithMetadata === "function" &&
	"put" in value &&
	typeof value.put === "function" &&
	"delete" in value &&
	typeof value.delete === "function" &&
	"list" in value &&
	typeof value.list === "function";

export default isKvBinding;
