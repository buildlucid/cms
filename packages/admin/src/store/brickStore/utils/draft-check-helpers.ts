import type {
	DocumentVersionCheckResponse,
	InternalDocumentField,
} from "@types";

type DraftCheckField = DocumentVersionCheckResponse["fields"][number];

const normalizeDraftCheckField = (
	field: DraftCheckField,
): InternalDocumentField => {
	return {
		key: field.key,
		type: field.type,
		value: field.value,
		translations: field.translations,
		groupRef: field.groupRef,
		groups: field.groups?.map((group, groupIndex) => ({
			ref: group.ref,
			open: group.open ?? false,
			order: group.order ?? groupIndex,
			fields: group.fields.map((groupField) =>
				normalizeDraftCheckField(groupField),
			),
		})),
	};
};

const mergeNormalizedDraftCheckFields = (
	fields: Array<InternalDocumentField>,
	nextFields: Array<InternalDocumentField>,
) => {
	nextFields.forEach((normalizedField) => {
		const existingIndex = fields.findIndex(
			(field) =>
				field.key === normalizedField.key &&
				(field.groupRef ?? null) === (normalizedField.groupRef ?? null),
		);
		const existingField = fields[existingIndex];

		if (!existingField) {
			fields.push(normalizedField);
			return;
		}

		if (
			existingField.type === "repeater" &&
			normalizedField.type === "repeater" &&
			normalizedField.groups !== undefined
		) {
			const existingGroups = existingField.groups ?? [];
			const mergedGroups = [...existingGroups];

			normalizedField.groups.forEach((nextGroup) => {
				const existingGroupIndex = mergedGroups.findIndex(
					(group) => group.ref === nextGroup.ref,
				);

				const existingGroup = mergedGroups[existingGroupIndex];

				if (!existingGroup) {
					mergedGroups.push(nextGroup);
					return;
				}
				const mergedGroupFields = [...existingGroup.fields];

				mergeNormalizedDraftCheckFields(mergedGroupFields, nextGroup.fields);

				mergedGroups[existingGroupIndex] = {
					...existingGroup,
					...nextGroup,
					open: existingGroup.open ?? nextGroup.open,
					fields: mergedGroupFields,
				};
			});

			fields[existingIndex] = {
				...existingField,
				...normalizedField,
				groups: mergedGroups,
			};

			return;
		}

		fields[existingIndex] = {
			...existingField,
			...normalizedField,
		};
	});
};

/** Merges check response fields into existing builder-store field state. */
export const mergeDraftCheckFields = (
	fields: Array<InternalDocumentField>,
	nextFields: Array<DraftCheckField>,
) => {
	mergeNormalizedDraftCheckFields(
		fields,
		nextFields.map((field) => normalizeDraftCheckField(field)),
	);
};
