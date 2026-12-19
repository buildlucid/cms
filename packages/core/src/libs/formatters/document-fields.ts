import type { DataFieldType } from "@lucidcms/types";
import type {
	DocumentField,
	DocumentFieldPlainValue,
	DocumentFieldValueMap,
	FieldConfig,
	FieldTypes,
	FieldValue,
	InternalDocumentField,
	InternalDocumentFieldGroup,
	Refs,
	ResolvedLucidConfig,
	TranslationSource,
} from "../../exports/types.js";
import fieldConfigs from "../collection/custom-fields/field-configs.js";
import { fieldHooks } from "../collection/custom-fields/registered-fields.js";
import {
	getFieldDatabaseConfig,
	isStorageMode,
	isTreeTableType,
} from "../collection/custom-fields/storage/index.js";
import type BrickDefinition from "../collection/definitions/brick/index.js";
import type CollectionDefinition from "../collection/definitions/collection/index.js";
import { getFieldSetState } from "../collection/definitions/fields/field-set-state.js";
import prefixGeneratedColName from "../collection/helpers/prefix-generated-column-name.js";
import type { ResolvedCollectionLocalization } from "../collection/helpers/resolve-collection-localization.js";
import type { CollectionSchemaTable } from "../collection/schema/types.js";
import type {
	LucidBricksTable,
	LucidBrickTableName,
} from "../db/tables/index.js";
import type { Select } from "../db/types.js";
import type { BrickQueryResponse } from "../repositories/document-bricks.js";
import type { DocumentQueryResponse } from "../repositories/documents.js";
import getFieldTranslation from "../translations/get-field-translation.js";
import hashTranslationText from "../translations/hash-translation-text.js";
import formatter from "./helpers.js";
import { itemRef } from "./preview-targets.js";

export interface FieldFormatMeta {
	/** Read authoring values without display defaults or hydrated references. */
	editable?: boolean;
	/** Adds each translated field's `sourceHash`, for editors telling which translations are out of date. */
	sourceHashes?: boolean;
	builder: BrickDefinition | CollectionDefinition;
	host: string;
	collection: CollectionDefinition;
	localization: ResolvedCollectionLocalization;
	/** Identifies the brick schema and table. Omit for `document-fields`. */
	brickKey: string | undefined;
	config: ResolvedLucidConfig;
	bricksTableSchema: Array<CollectionSchemaTable<LucidBrickTableName>>;
}

interface FieldFormatData {
	/** The filtered target brick table rows, grouped by position, each row represent a different locale for the same brick instance */
	brickRows: Select<LucidBricksTable>[];
	/** The entire bricksQuery or DocumentQueryResponse response data - used to select tree-table rows from later */
	bricksQuery: BrickQueryResponse | DocumentQueryResponse;
	/** The schema for the entire collection and all possible bricks */
	bricksSchema: Array<CollectionSchemaTable<LucidBrickTableName>>;
	/** Formatted refs used by custom fields to derive response-only values. */
	refs?: Refs | null;
}

interface IntermediaryFieldValues {
	value: unknown;
	locale: string | null;
	translationSource?: TranslationSource;
}

const getBrickTreeRows = (props: {
	bricksQuery: BrickQueryResponse | DocumentQueryResponse;
	bricksSchema: Array<CollectionSchemaTable<LucidBrickTableName>>;
	collectionKey: string;
	brickKey: string | undefined;
	treeFieldKey: string;
	treeLevel: number;
	relationIds: number[];
}): Select<LucidBricksTable>[] => {
	const matchingSchema = props.bricksSchema.find((schema) => {
		if (schema.key.collection !== props.collectionKey) return false;
		if (props.brickKey !== undefined && schema.key.brick !== props.brickKey) {
			return false;
		}
		if (!isTreeTableType(schema.type)) return false;
		if (props.brickKey === undefined && schema.key.brick !== undefined) {
			return false;
		}
		const treePath = schema.key.fieldPath;
		if (!treePath || treePath.length === 0) return false;
		if (treePath.length !== props.treeLevel + 1) return false;
		if (treePath[treePath.length - 1] !== props.treeFieldKey) return false;

		return true;
	});

	if (matchingSchema && matchingSchema.name in props.bricksQuery) {
		const rows = props.bricksQuery[matchingSchema.name];
		if (!rows) return [];

		if (props.treeLevel === 0) {
			return rows.filter(
				(r) => r.brick_id && props.relationIds.includes(r.brick_id),
			);
		}

		return rows.filter(
			(r) => r.parent_id && props.relationIds.includes(r.parent_id),
		);
	}
	return [];
};

const getRelationRows = (props: {
	bricksQuery: BrickQueryResponse | DocumentQueryResponse;
	bricksSchema: Array<CollectionSchemaTable<LucidBrickTableName>>;
	collectionKey: string;
	brickKey: string | undefined;
	fieldKey: string;
	relationIds: number[];
	tableType: CollectionSchemaTable<LucidBrickTableName>["type"];
}): Select<LucidBricksTable>[] => {
	const databaseConfig = getFieldDatabaseConfig(props.tableType);
	if (!databaseConfig || !isStorageMode(databaseConfig, "relation-table")) {
		return [];
	}

	const matchingSchema = props.bricksSchema.find((schema) => {
		if (schema.key.collection !== props.collectionKey) return false;
		if (schema.type !== props.tableType) return false;
		if (props.brickKey !== undefined && schema.key.brick !== props.brickKey) {
			return false;
		}
		if (props.brickKey === undefined && schema.key.brick !== undefined) {
			return false;
		}

		const relationPath = schema.key.fieldPath;
		if (relationPath?.length !== 1) return false;

		return relationPath[0] === props.fieldKey;
	});

	if (!matchingSchema || !(matchingSchema.name in props.bricksQuery)) {
		return [];
	}

	const rows = props.bricksQuery[matchingSchema.name];
	if (!rows) return [];

	return rows.filter(
		(row) =>
			typeof row.parent_id === "number" &&
			props.relationIds.includes(row.parent_id),
	);
};

const getFieldValues = (
	data: FieldFormatData,
	meta: FieldFormatMeta & {
		fieldConfig: FieldConfig<FieldTypes>;
	},
): IntermediaryFieldValues[] => {
	const fieldInstance = getFieldSetState(meta.builder).fields.get(
		meta.fieldConfig.key,
	);
	if (!fieldInstance) return [];

	const databaseConfig = fieldConfigs[meta.fieldConfig.type].database;
	if (!isStorageMode(databaseConfig, "relation-table")) {
		const fieldKey = prefixGeneratedColName(meta.fieldConfig.key);

		return data.brickRows.map((row) => ({
			value: row[fieldKey],
			locale: row.locale,
			translationSource: row.translation_sources?.[meta.fieldConfig.key],
		}));
	}

	const relationRows = getRelationRows({
		bricksQuery: data.bricksQuery,
		bricksSchema: data.bricksSchema,
		collectionKey: meta.collection.key,
		brickKey: meta.brickKey,
		fieldKey: meta.fieldConfig.key,
		relationIds: data.brickRows.flatMap((row) => row.id),
		tableType: databaseConfig.tableType,
	});

	return meta.localization.rowLocales.map((locale) => {
		const sourceLocale =
			locale !== null &&
			locale === meta.localization.defaultLocale &&
			!data.brickRows.some((row) => row.locale === locale)
				? null
				: locale;

		const localeValues = relationRows
			.filter((row) => row.locale === sourceLocale)
			.sort((a, b) => a.position - b.position)
			.reduce<unknown[]>((acc, row) => {
				const value = fieldInstance.extractRelationFieldValue(row);
				if (value !== null) acc.push(value);
				return acc;
			}, []);

		return {
			value: localeValues,
			locale,
		};
	});
};

const isTreeTableFieldType = (type: FieldTypes): boolean => {
	return isStorageMode(fieldConfigs[type].database, "tree-table");
};

const getTreeTableChildFieldConfig = (
	field: FieldConfig<FieldTypes>,
): FieldConfig<FieldTypes>[] | null => {
	if (!isTreeTableFieldType(field.type)) return null;
	if (!("fields" in field)) return null;
	if (!Array.isArray(field.fields)) return null;
	return field.fields;
};

/**
 * The entry point for building out the InternalDocumentField array.
 *
 * Formats stored rows into the nested internal document field shape.
 */
const formatMultiple = (
	data: FieldFormatData,
	meta: FieldFormatMeta,
): InternalDocumentField[] => {
	return buildFieldTree(data, {
		builder: meta.builder,
		fieldConfig: meta.builder.persistedFieldTree,
		host: meta.host,
		localization: meta.localization,
		collection: meta.collection,
		brickKey: meta.brickKey,
		config: meta.config,
		bricksTableSchema: meta.bricksTableSchema,
		editable: meta.editable,
		sourceHashes: meta.sourceHashes,
	});
};

const buildFieldTree = (
	data: FieldFormatData,
	meta: FieldFormatMeta & {
		fieldConfig: FieldConfig<FieldTypes>[];
		treeLevel?: number;
		groupRef?: string;
	},
): InternalDocumentField[] => {
	const fieldsRes: InternalDocumentField[] = [];

	for (const config of meta.fieldConfig) {
		if (
			config.type === "tab" ||
			config.type === "section" ||
			config.type === "collapsible"
		) {
			continue;
		}

		const treeTableChildFields = getTreeTableChildFieldConfig(config);
		if (treeTableChildFields) {
			fieldsRes.push({
				key: config.key,
				type: config.type,
				groupRef: meta.groupRef,
				groups: buildTreeGroups(data, {
					builder: meta.builder,
					treeFieldConfig: config,
					treeChildFields: treeTableChildFields,
					host: meta.host,
					localization: meta.localization,
					collection: meta.collection,
					brickKey: meta.brickKey,
					treeLevel: meta.treeLevel || 0,
					groupRef: meta.groupRef,
					config: meta.config,
					bricksTableSchema: meta.bricksTableSchema,
					editable: meta.editable,
					sourceHashes: meta.sourceHashes,
				}),
			});
			continue;
		}

		const fieldValues = getFieldValues(data, {
			builder: meta.builder,
			fieldConfig: config,
			host: meta.host,
			localization: meta.localization,
			collection: meta.collection,
			brickKey: meta.brickKey,
			config: meta.config,
			bricksTableSchema: meta.bricksTableSchema,
			editable: meta.editable,
			sourceHashes: meta.sourceHashes,
		});

		const fieldValue = buildField(
			{
				values: fieldValues,
				defaultLocale: meta.localization.defaultLocale,
				refs: data.refs,
			},
			{
				builder: meta.builder,
				fieldConfig: config,
				host: meta.host,
				localization: meta.localization,
				collection: meta.collection,
				brickKey: meta.brickKey,
				config: meta.config,
				groupRef: meta.groupRef,
				bricksTableSchema: meta.bricksTableSchema,
				editable: meta.editable,
				sourceHashes: meta.sourceHashes,
			},
		);
		if (fieldValue) fieldsRes.push(fieldValue);
	}

	return fieldsRes;
};

const buildField = (
	data: {
		values: IntermediaryFieldValues[];
		defaultLocale: string | null;
		refs?: Refs | null;
	},
	meta: FieldFormatMeta & {
		fieldConfig: FieldConfig<DataFieldType>;
		groupRef?: string;
	},
): InternalDocumentField | null => {
	const cfInstance = getFieldSetState(meta.builder).fields.get(
		meta.fieldConfig.key,
	);
	if (!cfInstance) return null;
	const resource =
		"resource" in meta.fieldConfig ? meta.fieldConfig.resource : undefined;

	if (
		!isTreeTableFieldType(meta.fieldConfig.type) &&
		cfInstance.localizedEnabled === true &&
		meta.localization.enabled
	) {
		const fieldTranslations: Record<string, FieldValue> = {};
		const translationSources: Record<string, TranslationSource> = {};

		for (const locale of meta.localization.locales) {
			const localeValue =
				data.values.find((v) => v.locale === locale) ??
				(locale === data.defaultLocale
					? data.values.find((v) => v.locale === null)
					: undefined);

			if (localeValue?.translationSource && locale !== data.defaultLocale) {
				translationSources[locale] = localeValue.translationSource;
			}
			if (localeValue) {
				fieldTranslations[locale] = meta.editable
					? cfInstance.formatEditableValue(localeValue.value)
					: cfInstance.formatResponseValue(localeValue.value, {
							locale,
							refs: data.refs ?? null,
						});
			} else {
				fieldTranslations[locale] = null;
			}
		}

		const translation = getFieldTranslation(meta.localization, {
			instance: cfInstance,
		});
		const sourceValue =
			data.values.find((v) => v.locale === data.defaultLocale) ??
			data.values.find((v) => v.locale === null);
		const sourceText = meta.sourceHashes
			? translation?.read(cfInstance.formatEditableValue(sourceValue?.value))
			: null;

		return {
			key: meta.fieldConfig.key,
			type: meta.fieldConfig.type,
			...(resource ? { resource } : {}),
			groupRef: meta.groupRef,
			translations: fieldTranslations,
			...(translation && Object.keys(translationSources).length > 0
				? { translationSources }
				: {}),
			...(sourceText ? { sourceHash: hashTranslationText(sourceText) } : {}),
		};
	}

	const defaultValue = data.values.find(
		(f) => f.locale === meta.localization.storageLocale,
	);
	if (!defaultValue) return null;

	return {
		key: meta.fieldConfig.key,
		type: meta.fieldConfig.type,
		...(resource ? { resource } : {}),
		value: meta.editable
			? cfInstance.formatEditableValue(defaultValue.value)
			: cfInstance.formatResponseValue(defaultValue.value, {
					locale: meta.localization.storageLocale,
					refs: data.refs ?? null,
				}),
		groupRef: meta.groupRef,
	};
};

const buildTreeGroups = (
	data: FieldFormatData,
	meta: FieldFormatMeta & {
		treeFieldConfig: FieldConfig<FieldTypes>;
		treeChildFields: FieldConfig<FieldTypes>[];
		treeLevel: number;
		groupRef?: string;
	},
): InternalDocumentFieldGroup[] => {
	const groupsRes: InternalDocumentFieldGroup[] = [];

	const treeRows = getBrickTreeRows({
		bricksQuery: data.bricksQuery,
		bricksSchema: data.bricksSchema,
		collectionKey: meta.collection.key,
		brickKey: meta.brickKey,
		treeFieldKey: meta.treeFieldConfig.key,
		treeLevel: meta.treeLevel,
		relationIds: data.brickRows.flatMap((b) => b.id),
	});

	const groups = Map.groupBy(treeRows, (item) => {
		return item.group_instance_id;
	});
	groups.forEach((localeRows) => {
		const openState = localeRows[0]?.is_open ?? false;
		const ref = localeRows[0]?.group_instance_id;
		if (!ref) return;

		groupsRes.push({
			ref: ref,
			order: localeRows[0]?.position ?? 0,
			open: formatter.formatBoolean(openState),
			fields: buildFieldTree(
				{
					brickRows: localeRows,
					bricksQuery: data.bricksQuery,
					bricksSchema: data.bricksSchema,
					refs: data.refs,
				},
				{
					builder: meta.builder,
					host: meta.host,
					localization: meta.localization,
					collection: meta.collection,
					brickKey: meta.brickKey,
					fieldConfig: meta.treeChildFields,
					treeLevel: meta.treeLevel + 1,
					config: meta.config,
					groupRef: ref,
					bricksTableSchema: meta.bricksTableSchema,
					editable: meta.editable,
					sourceHashes: meta.sourceHashes,
				},
			),
		});
	});

	return groupsRes.sort((a, b) => a.order - b.order);
};

/**
 * Returns fields as an object, with the keys being the custom field keys instead of an array of fields
 */
const objectifyFields = (
	fields: InternalDocumentField[],
): Record<string, DocumentField> => {
	return fields.reduce<Record<string, DocumentField>>((acc, field) => {
		acc[field.key] = {
			...field,
			groups: field.groups?.map((g) => {
				return {
					...g,
					fields: objectifyFields(g.fields),
				};
			}),
		} satisfies DocumentField;
		return acc;
	}, {});
};

const toItem = (
	group: NonNullable<InternalDocumentField["groups"]>[number],
	values: DocumentFieldValueMap,
	itemRefs: boolean,
) => (itemRefs ? Object.assign(values, { [itemRef]: group.ref }) : values);

const flattenFieldValue = (
	field: InternalDocumentField,
	itemRefs: boolean,
): DocumentFieldPlainValue => {
	if (field.groups) {
		return field.groups.map((group) =>
			toItem(group, flattenFields(group.fields, undefined, itemRefs), itemRefs),
		);
	}

	if (field.translations) {
		return field.translations;
	}

	if ("value" in field) {
		return field.value;
	}

	return null;
};

const collectContentFieldValues = (
	target: DocumentFieldValueMap,
	fieldMap: Map<string, InternalDocumentField>,
	configs: FieldConfig<FieldTypes>[],
	itemRefs: boolean,
): void => {
	for (const config of configs) {
		const children = fieldHooks[config.type].contentChildren?.(config);
		if (children) {
			if (children.output === "inline") {
				collectContentFieldValues(target, fieldMap, children.fields, itemRefs);
			} else {
				const nested: DocumentFieldValueMap = {};
				collectContentFieldValues(nested, fieldMap, children.fields, itemRefs);
				target[config.key] = nested;
			}
			continue;
		}

		const field = fieldMap.get(config.key);
		if (!field) continue;

		if (field.groups) {
			const childConfigs =
				"fields" in config && Array.isArray(config.fields)
					? (config.fields as FieldConfig<FieldTypes>[])
					: undefined;
			target[config.key] = field.groups.map((group) =>
				toItem(
					group,
					flattenFields(group.fields, childConfigs, itemRefs),
					itemRefs,
				),
			);
			continue;
		}

		target[config.key] = flattenFieldValue(field, itemRefs);
	}
};

/**
 * Flattens content values, nesting or inlining section and collapsible children according to
 * `output`.
 */
const flattenFields = (
	fields: InternalDocumentField[],
	contentFieldTree?: FieldConfig<FieldTypes>[],
	itemRefs = false,
): DocumentFieldValueMap => {
	if (!contentFieldTree) {
		return fields.reduce<DocumentFieldValueMap>((acc, field) => {
			acc[field.key] = flattenFieldValue(field, itemRefs);
			return acc;
		}, {});
	}

	const fieldMap = new Map(fields.map((field) => [field.key, field]));
	const result: DocumentFieldValueMap = {};
	collectContentFieldValues(result, fieldMap, contentFieldTree, itemRefs);
	return result;
};

export default {
	formatMultiple,
	objectifyFields,
	flattenFields,
};
