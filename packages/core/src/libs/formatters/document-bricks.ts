import type {
	InternalDocumentField,
	ResolvedLucidConfig,
} from "../../exports/types.js";
import type { InternalDocumentBrick, Refs } from "../../types/response.js";
import type CollectionDefinition from "../collection/definitions/collection/index.js";
import resolveCollectionLocalization from "../collection/helpers/resolve-collection-localization.js";
import type { CollectionSchemaTable } from "../collection/schema/types.js";
import type { LucidBrickTableName } from "../db/tables/index.js";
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

export default {
	formatMultiple,
	formatDocumentFields,
};
