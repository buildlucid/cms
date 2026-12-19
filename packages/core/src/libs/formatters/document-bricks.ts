import type {
	InternalDocumentField,
	ResolvedLucidConfig,
} from "../../exports/types.js";
import type { InternalDocumentBrick, Refs } from "../../types/response.js";
import {
	getFieldDatabaseConfig,
	isStorageMode,
	isTreeTableType,
} from "../collection/custom-fields/storage/index.js";
import type CollectionDefinition from "../collection/definitions/collection/index.js";
import resolveCollectionLocalization from "../collection/helpers/resolve-collection-localization.js";
import type { CollectionSchemaTable } from "../collection/schema/types.js";
import type {
	LucidBricksTable,
	LucidBrickTableName,
} from "../db/tables/index.js";
import type { Select } from "../db/types.js";
import type { BrickQueryResponse } from "../repositories/document-bricks.js";
import type { DocumentQueryResponse } from "../repositories/documents.js";
import documentFieldsFormatter from "./document-fields.js";
import formatter from "./helpers.js";

const formatMultiple = (props: {
	bricksQuery: BrickQueryResponse | DocumentQueryResponse;
	collection: CollectionDefinition;
	bricksSchema: Array<CollectionSchemaTable<LucidBrickTableName>>;
	refs?: Refs | null;
	config: ResolvedLucidConfig;
	host: string;
	editable?: boolean;
	sourceHashes?: boolean;
}): InternalDocumentBrick[] => {
	const localization = resolveCollectionLocalization({
		localization: props.config.localization,
		collection: props.collection,
	});
	const brickSchemas = props.bricksSchema.filter(
		(schema) => schema.type === "brick",
	);
	if (brickSchemas.length === 0) return [];

	const brickResponses: InternalDocumentBrick[] = [];

	for (const schema of brickSchemas) {
		const tableData = props.bricksQuery[schema.name];
		if (!tableData || tableData.length === 0) continue;

		const rowsByBrickInstanceId = Map.groupBy(
			tableData,
			(item) => item.brick_instance_id,
		);

		for (const [position, rows] of rowsByBrickInstanceId.entries()) {
			if (position === undefined || !rows || rows.length === 0) continue;

			const firstRow = rows[0];
			if (!firstRow) continue;
			if (!firstRow.brick_type) continue;

			const brickKey = schema.key.brick;
			if (!brickKey) continue;

			const brickBuilder = props.collection.brickInstances.find(
				(b) => b.key === brickKey,
			);
			if (!brickBuilder) continue;

			const ref = firstRow.brick_instance_id;
			if (!ref) continue;

			brickResponses.push({
				ref,
				key: brickKey,
				order: firstRow.position,
				open: formatter.formatBoolean(firstRow.is_open),
				type: firstRow.brick_type,
				id: firstRow.id,
				fields: documentFieldsFormatter.formatMultiple(
					{
						brickRows: rows,
						bricksQuery: props.bricksQuery,
						bricksSchema: props.bricksSchema,
						refs: props.refs,
					},
					{
						host: props.host,
						builder: brickBuilder,
						collection: props.collection,
						localization,
						brickKey: brickKey,
						config: props.config,
						bricksTableSchema: props.bricksSchema,
						editable: props.editable,
						sourceHashes: props.sourceHashes,
					},
				),
			});
		}
	}

	return brickResponses.sort((a, b) => a.order - b.order);
};

const formatDocumentFields = (props: {
	bricksQuery: BrickQueryResponse | DocumentQueryResponse;
	collection: CollectionDefinition;
	bricksSchema: Array<CollectionSchemaTable<LucidBrickTableName>>;
	refs?: Refs | null;
	config: ResolvedLucidConfig;
	host: string;
	editable?: boolean;
	sourceHashes?: boolean;
}): InternalDocumentField[] => {
	const localization = resolveCollectionLocalization({
		localization: props.config.localization,
		collection: props.collection,
	});

	const documentFieldsSchema = props.bricksSchema.find(
		(bs) => bs.type === "document-fields",
	);
	if (!documentFieldsSchema) return [];

	const tableData = props.bricksQuery[documentFieldsSchema.name];
	if (!tableData) return [];

	const rowsByPos = Map.groupBy(tableData, (item) => item.position);
	const rowOne = rowsByPos.get(0);

	if (!rowOne) return [];

	return documentFieldsFormatter.formatMultiple(
		{
			brickRows: rowOne,
			bricksQuery: props.bricksQuery,
			bricksSchema: props.bricksSchema,
			refs: props.refs,
		},
		{
			host: props.host,
			builder: props.collection,
			collection: props.collection,
			localization,
			brickKey: undefined,
			config: props.config,
			bricksTableSchema: props.bricksSchema,
			editable: props.editable,
			sourceHashes: props.sourceHashes,
		},
	);
};

/**
 * Resolves the target tree-table field rows based on schema path metadata.
 */
const getBrickTreeRows = (props: {
	bricksQuery: BrickQueryResponse | DocumentQueryResponse;
	bricksSchema: Array<CollectionSchemaTable<LucidBrickTableName>>;
	collectionKey: string;
	brickKey: string | undefined;
	treeFieldKey: string;
	treeLevel: number;
	/** Filters the response based on root IDs or parent IDs depending on tree depth. */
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

/**
 * Resolves the target relation-table rows linked to the provided parent rows.
 */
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

export default {
	formatMultiple,
	formatDocumentFields,
	getBrickTreeRows,
	getRelationRows,
};
