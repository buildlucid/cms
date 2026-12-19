import type CustomField from "../../custom-fields/custom-field.js";
import type { FieldTypes } from "../../custom-fields/types.js";
import type FieldSet from "./index.js";
import type { FieldSetMeta } from "./types.js";

export type FieldSetState = {
	fields: Map<string, CustomField<FieldTypes>>;
	meta: FieldSetMeta;
};

export const fieldState = Symbol.for("lucidcms.field-set.state");

/** Internal field instances used for persistence and validation. */
export const getFieldSetState = (builder: FieldSet) => builder[fieldState];
