import {
	getFieldDatabaseConfig,
	isStorageMode,
} from "../../libs/collection/custom-fields/storage/index.js";
import type CollectionDefinition from "../../libs/collection/definitions/collection/index.js";
import { getBricksTableSchema } from "../../libs/collection/schema/runtime/runtime-schema-selectors.js";
import { DocumentBricksRepository } from "../../libs/repositories/index.js";
import type { ServiceFn } from "../../utils/services/types.js";
import recordTable from "../document-references/record-table.js";
import type { InsertBrickTables } from "./helpers/construct-brick-table.js";

/**
 * Inserts aggregated brick tables in dependency order while resolving temporary
 * parent and root references between batches.
 */
const insertBrickTables: ServiceFn<
	[
		{
			tables: InsertBrickTables[];
			collection: CollectionDefinition;
		},
	],
	undefined
> = async (context, data) => {
	const Bricks = new DocumentBricksRepository(context.db);

	const idMapping: Record<number, number> = {};

	const bricksTableSchemaRes = await getBricksTableSchema(
		context,
		data.collection.key,
	);
	if (bricksTableSchemaRes.error) return bricksTableSchemaRes;

	for (const table of data.tables) {
		if (table.data.length === 0) {
			continue;
		}

		// update parent and brick IDs using the mappings before inserting
		for (const row of table.data) {
			if (
				"parent_id_ref" in row &&
				typeof row.parent_id_ref === "number" &&
				row.parent_id_ref < 0
			) {
				// try primary mapping first
				const mappedId = idMapping[row.parent_id_ref];
				if (mappedId) {
					row.parent_id = mappedId;
				}
				// fall back to parent_id mapping if available
				else if (
					"parent_id" in row &&
					typeof row.parent_id === "number" &&
					row.parent_id < 0 &&
					idMapping[row.parent_id]
				) {
					row.parent_id = idMapping[row.parent_id];
				}
			}

			// relation tables use parent_id directly as their transient parent ref.
			if (
				"parent_id" in row &&
				typeof row.parent_id === "number" &&
				row.parent_id < 0
			) {
				const mappedId = idMapping[row.parent_id];
				if (mappedId) row.parent_id = mappedId;
			}

			if (
				"brick_id" in row &&
				typeof row.brick_id === "number" &&
				row.brick_id < 0
			) {
				// Look up the actual brick ID from the mapping
				const mappedBrickId = idMapping[row.brick_id];
				if (mappedBrickId) row.brick_id = mappedBrickId;
			}
		}

		const schema = bricksTableSchemaRes.data.find(
			(s) => s.name === table.table,
		);
		const fieldDatabaseConfig = schema
			? getFieldDatabaseConfig(schema.type)
			: null;
		const isTreeTableInsert =
			fieldDatabaseConfig !== null &&
			isStorageMode(fieldDatabaseConfig, "tree-table");

		if (schema) {
			const references = await recordTable(context, {
				collection: data.collection,
				schema,
				rows: table.data,
			});
			if (references.error) return references;
		}

		const response = await Bricks.insertRows({
			table: table.table,
			rows: table.data,
		});
		if (response.error) return response;

		for (const row of response.data) {
			if (
				isTreeTableInsert &&
				typeof row.parent_id_ref === "number" &&
				row.parent_id_ref < 0
			) {
				idMapping[row.parent_id_ref] = row.id;
			}
			if (typeof row.brick_id_ref === "number" && row.brick_id_ref < 0) {
				idMapping[row.brick_id_ref] = row.id;
			}
		}
	}

	return {
		error: undefined,
		data: undefined,
	};
};

export default insertBrickTables;
