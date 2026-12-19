import type {
	BrickError,
	DocumentField,
	DocumentRef,
	EmailRef,
	FieldError,
	InternalDocumentField,
	MediaRef,
	Refs,
	RelationFieldValue,
	UserRef,
} from "@types";
import brickStore, { type BrickData } from "@/store/brickStore/brickStore";
import type { CollectionLeafFieldConfig } from "@/types/collection-config";
import { isDocumentRef } from "@/utils/document-ref-helpers";

type UpsertBrickData = Omit<BrickData, "type"> & {
	type: "builder" | "fixed" | "embedded";
};

const getCollectionPseudoBrickFields = () => {
	const pseudoBrick = brickStore.get.bricks.find(
		(b) => b.type === "collection-fields",
	);
	if (!pseudoBrick) return [];
	return pseudoBrick.fields;
};

const getUpsertBricks = (): UpsertBrickData[] =>
	brickStore.get.bricks.filter(
		(brick): brick is UpsertBrickData => brick.type !== "collection-fields",
	);

const customFieldId = (props: {
	scope?: string;
	key: string;
	brickIndex: number;
	groupRef?: string;
}): string => {
	if (props.groupRef === undefined) {
		return `${props.scope ?? ""}field-${props.key}-${props.brickIndex}`;
	}
	return `${props.scope ?? ""}field-${props.key}-${props.brickIndex}-${props.groupRef}`;
};

const getFieldValue = <T>(props: {
	fieldConfig: CollectionLeafFieldConfig;
	fieldData?: InternalDocumentField;
	contentLocale: string;
	collectionLocalized?: boolean;
}) => {
	if (!props.fieldData) return undefined;

	const collectionLocalized =
		props.collectionLocalized ?? brickStore.get.collectionLocalized;

	if (props.fieldConfig.localized === true && collectionLocalized === true) {
		return props.fieldData.translations?.[props.contentLocale] as T;
	}
	return props.fieldData.value as T;
};

const getFirstRelationValue = (
	fieldValue: number[] | null | undefined,
): number | undefined => {
	if (!fieldValue?.length) return undefined;
	return fieldValue[0];
};

const getFirstRelationFieldValue = (
	fieldValue: RelationFieldValue[] | null | undefined,
): RelationFieldValue | undefined => {
	if (!fieldValue?.length) return undefined;
	return fieldValue[0];
};

type FieldRefsInput<TResource extends string = "media" | "users" | "emails"> = {
	refs: Refs;
	collection?: string;
} & (
	| {
			resource: "documents";
			fieldValue: RelationFieldValue[] | null | undefined;
	  }
	| {
			resource: TResource;
			fieldValue: number[] | null | undefined;
	  }
);

function getFieldRefs(props: {
	resource: "media";
	fieldValue: number[] | null | undefined;
	collection?: string;
	refs: Refs;
}): Array<NonNullable<MediaRef>>;
function getFieldRefs(props: {
	resource: "users";
	fieldValue: number[] | null | undefined;
	collection?: string;
	refs: Refs;
}): Array<NonNullable<UserRef>>;
function getFieldRefs(props: {
	resource: "emails";
	fieldValue: number[] | null | undefined;
	collection?: string;
	refs: Refs;
}): EmailRef[];
function getFieldRefs(props: {
	resource: "documents";
	fieldValue: RelationFieldValue[] | null | undefined;
	collection?: string;
	refs: Refs;
}): DocumentRef[];
function getFieldRefs(
	props: FieldRefsInput,
):
	| Array<NonNullable<MediaRef>>
	| Array<NonNullable<UserRef>>
	| EmailRef[]
	| DocumentRef[];
/**
 * Returns matching resource refs for an array-backed field, preserving selection order.
 */
function getFieldRefs(
	props: FieldRefsInput,
):
	| Array<NonNullable<MediaRef>>
	| Array<NonNullable<UserRef>>
	| EmailRef[]
	| DocumentRef[] {
	if (props.resource === "documents") {
		const refs = props.refs.documents?.filter(isDocumentRef) ?? [];
		const relationValues = props.fieldValue ?? [];
		return relationValues.reduce<DocumentRef[]>((acc, relation) => {
			const targetCollectionKey = props.collection ?? relation.collectionKey;
			const match = refs.find((ref) => {
				return (
					ref.id === relation.id && ref.collectionKey === targetCollectionKey
				);
			});

			if (match) acc.push(match);
			return acc;
		}, []);
	}

	const relationIds = props.fieldValue ?? [];

	if (props.resource === "media") {
		const refs = props.refs.media ?? [];
		return relationIds.reduce<Array<NonNullable<MediaRef>>>(
			(acc, relationId) => {
				const match = refs.find((ref) => ref.id === relationId);

				if (match) acc.push(match);
				return acc;
			},
			[],
		);
	}

	if (props.resource === "emails") {
		const refs = props.refs.emails ?? [];
		return relationIds.reduce<EmailRef[]>((acc, relationId) => {
			const match = refs.find((ref) => ref.id === relationId);

			if (match) acc.push(match);
			return acc;
		}, []);
	}

	const refs = props.refs.users ?? [];
	return relationIds.reduce<Array<NonNullable<UserRef>>>((acc, relationId) => {
		const match = refs.find((ref) => ref.id === relationId);

		if (match) acc.push(match);
		return acc;
	}, []);
}

function getFieldRef(props: {
	resource: "media";
	fieldValue: number[] | null | undefined;
	collection?: string;
	refs: Refs;
}): MediaRef | undefined;
function getFieldRef(props: {
	resource: "users";
	fieldValue: number[] | null | undefined;
	collection?: string;
	refs: Refs;
}): UserRef | undefined;
function getFieldRef(props: {
	resource: "documents";
	fieldValue: RelationFieldValue[] | null | undefined;
	collection?: string;
	refs: Refs;
}): DocumentRef | undefined;
function getFieldRef(
	props: FieldRefsInput<"media" | "users">,
): MediaRef | UserRef | DocumentRef | undefined {
	if (props.resource === "documents") {
		return getFieldRefs({
			resource: "documents",
			fieldValue: props.fieldValue,
			collection: props.collection,
			refs: props.refs,
		})[0];
	}

	if (props.resource === "media") {
		return getFieldRefs({
			resource: "media",
			fieldValue: props.fieldValue,
			collection: props.collection,
			refs: props.refs,
		})[0];
	}

	return getFieldRefs({
		resource: "users",
		fieldValue: props.fieldValue,
		collection: props.collection,
		refs: props.refs,
	})[0];
}

/**
 * Lists the locales with field or brick errors, so locale selects can flag them.
 */
const getErrorLocales = (props: {
	fieldErrors: FieldError[];
	brickErrors: BrickError[];
}): string[] => {
	const locales = new Set<string>();
	const collect = (field: FieldError) => {
		if (typeof field.localeCode === "string") locales.add(field.localeCode);
		for (const groupError of field.groupErrors ?? []) {
			for (const nestedField of groupError.fields) collect(nestedField);
		}
	};

	for (const field of props.fieldErrors) collect(field);
	for (const brick of props.brickErrors) {
		for (const field of brick.fields) collect(field);
	}

	return [...locales];
};

/**
 * Checks for field or brick errors on a locale other than the current one.
 */
const hasErrorsOnOtherLocale = (props: {
	currentLocale: string;
	fieldErrors: FieldError[];
	brickErrors: BrickError[];
}) => getErrorLocales(props).some((code) => code !== props.currentLocale);

/**
 * Converts a InternalDocumentField array into a DocumentField object
 */
const objectifyFields = (
	fields: InternalDocumentField[],
): Record<string, DocumentField> => {
	return fields.reduce<Record<string, DocumentField>>((acc, field) => {
		if (!field) return acc;

		acc[field.key] = {
			...field,
			groups: field.groups?.map((g) => {
				return {
					...g,
					fields: objectifyFields(g.fields || []),
				};
			}),
		} satisfies DocumentField;
		return acc;
	}, {});
};

// ---------------------------------------------
// Exports
const brickHelpers = {
	getCollectionPseudoBrickFields,
	getUpsertBricks,
	customFieldId,
	getFieldValue,
	getFirstRelationValue,
	getFirstRelationFieldValue,
	getFieldRefs,
	getFieldRef,
	hasErrorsOnOtherLocale,
	getErrorLocales,
	objectifyFields,
};

export default brickHelpers;
