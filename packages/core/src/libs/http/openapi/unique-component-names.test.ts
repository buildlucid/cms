import type { OpenAPIV3_1 } from "openapi-types";
import { expect, test } from "vitest";
import uniqueComponentNames from "./unique-component-names.js";

const ref = (name: string) =>
	({ $ref: `#/components/schemas/${name}` }) as OpenAPIV3_1.SchemaObject;
const refOf = (schema: OpenAPIV3_1.SchemaObject | undefined) =>
	(schema as OpenAPIV3_1.ReferenceObject | undefined)?.$ref;

test("gives same-named components from different schemas different, valid names", () => {
	const text = uniqueComponentNames({
		schema: ref("urn:example:Value"),
		components: { schemas: { "urn:example:Value": { type: "string" } } },
	});
	const count = uniqueComponentNames({
		schema: ref("urn:example:Value"),
		components: { schemas: { "urn:example:Value": { type: "integer" } } },
	});

	expect(refOf(text?.schema)).toMatch(
		/^#\/components\/schemas\/urn_example_Value_[0-9a-f]{8}$/,
	);
	expect(refOf(text?.schema)).not.toBe(refOf(count?.schema));
});

test("gives up when two names are the same once made valid", () => {
	expect(
		uniqueComponentNames({
			schema: ref("a:b"),
			components: { schemas: { "a:b": { type: "string" }, a_b: {} } },
		}),
	).toBeUndefined();
});
