import { snapshot } from "solid-js";

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
	typeof value === "object" &&
	value !== null &&
	Object.getPrototypeOf(value) === Object.prototype;

const unwrap = (value: unknown): unknown => {
	const source = snapshot(value);
	if (source !== value) return source;
	if (Array.isArray(value)) return value.map(unwrap);
	if (isPlainObject(value)) {
		return Object.fromEntries(
			Object.entries(value).map(([key, entry]) => [key, unwrap(entry)]),
		);
	}
	return value;
};

/** Copies a value that is, or holds, store data. The copy shares nothing with the store. */
const cloneStoreValue = <T>(value: T): T => structuredClone(unwrap(value)) as T;

export default cloneStoreValue;
