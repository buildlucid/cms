import isPlainObject from "../../utils/helpers/is-plain-object.js";

const schemaMapKeywords = new Set([
	"$defs",
	"definitions",
	"properties",
	"patternProperties",
	"dependentSchemas",
]);

const dataKeywords = new Set(["const", "default", "enum", "examples"]);

const isEmptySchema = (value: unknown) =>
	isPlainObject(value) && Object.keys(value).length === 0;

const toPortableValue = (value: unknown): unknown => {
	if (Array.isArray(value)) return value.map(toPortableValue);
	return isPlainObject(value) ? toPortableJsonSchema(value) : value;
};

/**
 * Respells a JSON Schema for MCP clients that map tool schemas onto narrower
 * dialects. `type` arrays become single-type `anyOf` branches, empty
 * `additionalProperties` become `true` and empty `items` are omitted. All are
 * equivalent in JSON Schema.
 */
export const toPortableJsonSchema = (
	schema: Record<PropertyKey, unknown>,
): Record<string, unknown> => {
	const portable: Record<string, unknown> = {};
	for (const [key, value] of Object.entries(schema)) {
		if (key === "type" && Array.isArray(value)) {
			portable.anyOf = value.map((type: unknown) => ({ type }));
		} else if (key === "additionalProperties" && isEmptySchema(value)) {
			portable[key] = true;
		} else if (key === "items" && isEmptySchema(value)) {
			continue;
		} else if (schemaMapKeywords.has(key) && isPlainObject(value)) {
			portable[key] = Object.fromEntries(
				Object.entries(value).map(([name, child]) => [
					name,
					toPortableValue(child),
				]),
			);
		} else {
			portable[key] = dataKeywords.has(key) ? value : toPortableValue(value);
		}
	}

	return portable;
};
