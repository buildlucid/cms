import type {
	InternalDocumentBrick,
	InternalDocumentField,
} from "../../../exports/types.js";
import type { BrickInputSchema } from "../../../schemas/collection-bricks.js";
import type { FieldInputSchema } from "../../../schemas/collection-fields.js";

/** Converts response fields into input fields. */
const prepareFields = (fields: InternalDocumentField[]): FieldInputSchema[] => {
	const preparedFields: FieldInputSchema[] = [];

	for (const field of fields) {
		const preparedField: FieldInputSchema = {
			key: field.key,
			type: field.type,
		};

		if (field.value !== undefined) preparedField.value = field.value;
		if (field.translations !== undefined) {
			preparedField.translations = { ...field.translations };
		}
		if (field.translationSources !== undefined) {
			preparedField.translationSources = { ...field.translationSources };
		}
		if (field.groups !== undefined) {
			preparedField.groups = field.groups.map((group) => ({
				ref: group.ref,
				order: group.order,
				open: group.open,
				fields: prepareFields(group.fields),
			}));
		}

		preparedFields.push(preparedField);
	}

	return preparedFields;
};

/** Converts persisted document content into a fresh document input payload. */
const prepareDuplicateContent = (data: {
	bricks: InternalDocumentBrick[];
	fields: InternalDocumentField[];
}): {
	bricks: BrickInputSchema[];
	fields: FieldInputSchema[];
} => ({
	bricks: data.bricks.map((brick) => ({
		ref: brick.ref,
		key: brick.key,
		order: brick.order,
		open: brick.open,
		type: brick.type,
		fields: prepareFields(brick.fields),
	})),
	fields: prepareFields(data.fields),
});

export default prepareDuplicateContent;
