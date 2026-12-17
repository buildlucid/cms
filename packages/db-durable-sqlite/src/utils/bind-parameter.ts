/** Converts a Kysely parameter to a value Cloudflare can bind without losing precision. */
const bindParameter = (value: unknown): SqlStorageValue => {
	if (
		value === null ||
		typeof value === "string" ||
		typeof value === "number" ||
		value instanceof ArrayBuffer
	) {
		return value;
	}
	if (typeof value === "boolean") return Number(value);
	if (typeof value === "bigint" && Number.isSafeInteger(Number(value))) {
		return Number(value);
	}
	if (value instanceof Uint8Array) return new Uint8Array(value).buffer;
	throw new TypeError("Unsupported Durable SQLite parameter.");
};

export default bindParameter;
