import type { StandardSchemaV1 } from "./types.js";

/** Validates synchronously. Returns `undefined` for async schemas. */
const validateSchemaSync = <Output>(
	schema: StandardSchemaV1<unknown, Output>,
	value: unknown,
): StandardSchemaV1.Result<Output> | undefined => {
	const result = schema["~standard"].validate(value);
	if (result instanceof Promise) {
		// oxlint-disable-next-line lucid/comments -- discarded promises would reject unhandled
		// Swallow rejections from async validators the caller won't await, or they become unhandled rejections.
		result.catch(() => {});
		return undefined;
	}

	return result;
};

export default validateSchemaSync;
