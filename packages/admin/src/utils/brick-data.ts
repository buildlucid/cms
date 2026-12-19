import type {
	Collection,
	FieldError,
	InternalCollectionDocument,
	InternalDocumentField,
} from "@types";
import { nanoid } from "nanoid";

export const findFieldRecursive = (props: {
	fields: InternalDocumentField[];
	targetKey: string;
	groupRef?: string;
	repeaterKey?: string;
}): InternalDocumentField | null => {
	for (const field of props.fields) {
		if (
			!props.repeaterKey &&
			field.key === props.targetKey &&
			(!field.groupRef || field.groupRef === props.groupRef)
		) {
			return field;
		}

		if (
			props.repeaterKey &&
			field.key === props.repeaterKey &&
			field.type === "repeater" &&
			field.groups
		) {
			for (const group of field.groups) {
				if (!props.groupRef || group.ref === props.groupRef) {
					for (const subField of group.fields) {
						if (
							subField.key === props.targetKey &&
							(!subField.groupRef || subField.groupRef === props.groupRef)
						) {
							return subField;
						}
						if (subField.type === "repeater") {
							const found = findFieldRecursive({
								fields: subField.groups?.flatMap((g) => g.fields) || [],
								targetKey: props.targetKey,
								groupRef: props.groupRef,
								repeaterKey: props.repeaterKey,
							});
							if (found) return found;
						}
					}
				}
			}
		} else if (field.groups) {
			const found = findFieldRecursive({
				fields: field.groups.flatMap((g) => g.fields),
				targetKey: props.targetKey,
				groupRef: props.groupRef,
				repeaterKey: props.repeaterKey,
			});
			if (found) return found;
		}
	}
	return null;
};

/** The ref of the brick the builder keeps the document's own fields in. */
export const pseudoBrickRef = "collection-pseudo-brick";

/** Finds a field by its keys and repeater item refs, eg. `["items", "<item ref>", "title"]`. */
export const getFieldAtContentPath = (
	fields: InternalDocumentField[],
	path: string[],
): InternalDocumentField | undefined => {
	const [key, groupRef, ...rest] = path;
	const field = fields.find((candidate) => candidate.key === key);
	if (!field || groupRef === undefined) return field;

	const group = field.groups?.find((candidate) => candidate.ref === groupRef);
	return group ? getFieldAtContentPath(group.fields, rest) : undefined;
};

const shouldClearFieldError = (
	fieldError: FieldError,
	target: {
		key: string;
		localeCode?: string | null;
		clearFromItemIndex?: number;
	},
) => {
	if (fieldError.key !== target.key) return false;
	if (
		target.localeCode !== undefined &&
		fieldError.localeCode !== target.localeCode
	) {
		return false;
	}

	if (target.clearFromItemIndex === undefined) {
		return true;
	}

	return (
		fieldError.itemIndex === undefined ||
		fieldError.itemIndex >= target.clearFromItemIndex
	);
};

const clearFieldErrorsAtLevel = (
	fieldErrors: FieldError[],
	target: {
		key: string;
		localeCode?: string | null;
		clearFromItemIndex?: number;
	},
) => {
	return fieldErrors.filter((fieldError) => {
		return !shouldClearFieldError(fieldError, target);
	});
};

const searchAndClearFieldErrors = (
	fieldErrors: FieldError[],
	target: {
		key: string;
		localeCode?: string | null;
		groupRef: string;
		clearFromItemIndex?: number;
	},
): FieldError[] => {
	return fieldErrors.reduce<FieldError[]>((acc, fieldError) => {
		if (!fieldError.groupErrors?.length) {
			acc.push(fieldError);
			return acc;
		}

		const nextGroupErrors = fieldError.groupErrors.reduce<
			typeof fieldError.groupErrors
		>((groupAcc, groupError) => {
			if (groupError.ref === target.groupRef) {
				const nextFields = clearFieldErrorsAtLevel(groupError.fields, target);
				if (nextFields.length > 0) {
					groupAcc.push({
						...groupError,
						fields: nextFields,
					});
				}
				return groupAcc;
			}

			const nextFields = searchAndClearFieldErrors(groupError.fields, target);
			if (nextFields.length > 0) {
				groupAcc.push({
					...groupError,
					fields: nextFields,
				});
			}
			return groupAcc;
		}, []);

		if (nextGroupErrors.length > 0) {
			acc.push({
				...fieldError,
				groupErrors: nextGroupErrors,
			});
		}

		return acc;
	}, []);
};

/**
 * Clears field errors from either the top level or a specific repeater group,
 * preserving unrelated errors elsewhere in the tree.
 */
export const clearTargetFieldErrors = (
	fieldErrors: FieldError[],
	target: {
		key: string;
		localeCode?: string | null;
		groupRef?: string;
		clearFromItemIndex?: number;
	},
) => {
	if (!target.groupRef) {
		return clearFieldErrorsAtLevel(fieldErrors, target);
	}

	return searchAndClearFieldErrors(fieldErrors, {
		...target,
		groupRef: target.groupRef,
	});
};

/** Fixed bricks occur once per key. Movable bricks keep their ref across saves, versions and reorders. */
export const getBrickSyncKey = (brick: {
	ref: string;
	type: "builder" | "fixed" | "embedded" | "collection-fields";
	key: string;
}): string => {
	if (brick.type === "collection-fields") return pseudoBrickRef;
	if (brick.type === "fixed") return `fixed:${brick.key}`;
	return `${brick.type}:${brick.key}:${brick.ref}`;
};

/**
 * Recursively preserves repeater group open states from the current store
 * fields while applying fresh field values from the server response.
 */
export const preserveRepeaterGroupOpenState = (
	nextFields: InternalDocumentField[] = [],
	currentFields: InternalDocumentField[] = [],
): InternalDocumentField[] => {
	const currentFieldsByKey = new Map(
		currentFields.map((field) => [field.key, field]),
	);

	for (const nextField of nextFields) {
		if (nextField.type !== "repeater" || !nextField.groups) continue;

		const currentField = currentFieldsByKey.get(nextField.key);
		const currentGroups =
			currentField?.type === "repeater" ? currentField.groups || [] : [];
		const currentGroupsByRef = new Map(
			currentGroups.map((group) => [group.ref, group]),
		);

		nextField.groups = nextField.groups.map((nextGroup) => {
			const currentGroup = currentGroupsByRef.get(nextGroup.ref);
			return {
				...nextGroup,
				open: currentGroup?.open ?? nextGroup.open,
				fields: preserveRepeaterGroupOpenState(
					nextGroup.fields || [],
					currentGroup?.fields || [],
				),
			};
		});
	}

	return nextFields;
};

/**
 * Builds the brick store payload from a document response, including the
 * collection pseudo brick and any missing fixed brick placeholders.
 */
export const buildBricks = (props: {
	document?: Pick<InternalCollectionDocument, "bricks" | "fields">;
	collection?: Collection;
}): Array<{
	ref: string;
	key: string;
	order: number;
	type: "builder" | "fixed" | "embedded" | "collection-fields";
	open: boolean;
	fields: InternalDocumentField[];
}> => {
	const documentBricks = structuredClone(props.document?.bricks) || [];
	const collectionFields = structuredClone(props.document?.fields) || [];
	const bricks = [
		{
			ref: pseudoBrickRef,
			key: pseudoBrickRef,
			order: -1,
			type: "collection-fields" as const,
			open: false,
			fields: collectionFields,
		},
		...documentBricks,
	];

	for (const fixedBrick of props.collection?.fixedBricks || []) {
		const hasFixedBrick = bricks.some(
			(brick) => brick.key === fixedBrick.key && brick.type === "fixed",
		);
		if (hasFixedBrick) continue;

		bricks.push({
			id: -1,
			ref: nanoid(),
			key: fixedBrick.key,
			fields: [],
			type: "fixed",
			open: false,
			order: -1,
		});
	}

	return bricks;
};
