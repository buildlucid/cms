import type {
	InferredColumn,
	InferredForeignKey,
	InferredIndex,
	InferredTable,
	KyselyDb,
	OnDelete,
	OnUpdate,
} from "@lucidcms/core/types";
import { type ColumnDataType, sql } from "kysely";
import formatDefaultValue from "./format-default-value.js";

/** Reads the application schema, excluding Cloudflare’s internal tables. */
const inferSchema = async (client: KyselyDb): Promise<InferredTable[]> => {
	const [{ rows: columns }, { rows: indexes }] = await Promise.all([
		sql<{
			table_name: string;
			name: string;
			type: ColumnDataType;
			notnull: number;
			dflt_value: string | null;
			pk: number;
			fk_table?: string;
			fk_id?: number;
			fk_seq?: number;
			fk_count?: number;
			fk_column?: string;
			fk_on_update: OnUpdate | null;
			fk_on_delete: OnDelete | null;
			is_unique: boolean;
		}>`
			WITH RECURSIVE
			tables AS (
				SELECT name as table_name
				FROM sqlite_master
				WHERE type='table'
					AND name NOT LIKE 'sqlite_%'
					AND name NOT GLOB '_cf_*'
			),
			table_info AS (
				SELECT
					tables.table_name,
					p.*
				FROM tables
				CROSS JOIN pragma_table_info(tables.table_name) as p
			),
			foreign_keys AS (
				SELECT
					tables.table_name,
					fk.'from' as column_name,
					fk.id as constraint_id,
					fk.seq as seq,
					count(*) OVER (PARTITION BY tables.table_name, fk.id) as column_count,
					fk.'table' as referenced_table,
					fk.'to' as referenced_column,
					fk.'on_update' as on_update,
					fk.'on_delete' as on_delete
				FROM tables
				CROSS JOIN pragma_foreign_key_list(tables.table_name) as fk
			),
			unique_constraints AS (
				SELECT
					tables.table_name,
					idx.name as index_name,
					idx.'unique' as is_unique,
					info.name as column_name
				FROM tables
				CROSS JOIN pragma_index_list(tables.table_name) as idx
				CROSS JOIN pragma_index_info(idx.name) as info
				WHERE idx.'unique' = 1
			)
			SELECT
				t.table_name,
				t.name,
				lower(t.type) as type,
				t."notnull",
				t.dflt_value,
				t.pk,
				fk.referenced_table as fk_table,
				fk.constraint_id as fk_id,
				fk.seq as fk_seq,
				fk.column_count as fk_count,
				fk.referenced_column as fk_column,
				lower(fk.on_update) as fk_on_update,
				lower(fk.on_delete) as fk_on_delete,
				CASE WHEN uc.column_name IS NOT NULL THEN 1 ELSE 0 END as is_unique
			FROM table_info t
			LEFT JOIN foreign_keys fk ON
				t.table_name = fk.table_name AND
				t.name = fk.column_name
			LEFT JOIN unique_constraints uc ON
				t.table_name = uc.table_name AND
				t.name = uc.column_name
		`.execute(client),
		sql<{
			table_name: string;
			index_name: string;
			is_unique: number;
			seqno: number;
			column_name: string;
		}>`
			WITH RECURSIVE
			tables AS (
				SELECT name as table_name
				FROM sqlite_master
				WHERE type='table'
					AND name NOT LIKE 'sqlite_%'
					AND name NOT GLOB '_cf_*'
			),
			indexes AS (
				SELECT
					tables.table_name,
					idx.name as index_name,
					idx.'unique' as is_unique
				FROM tables
				CROSS JOIN pragma_index_list(tables.table_name) as idx
				WHERE idx.origin = 'c'
					AND idx.name NOT LIKE 'sqlite_%'
			)
			SELECT
				indexes.table_name,
				indexes.index_name,
				indexes.is_unique,
				info.seqno,
				info.name as column_name
			FROM indexes
			CROSS JOIN pragma_index_info(indexes.index_name) as info
			ORDER BY indexes.table_name, indexes.index_name, info.seqno
		`.execute(client),
	]);

	const tableMap = new Map<string, InferredTable>();
	const foreignKeyMap = new Map<string, InferredForeignKey>();

	for (const row of columns) {
		let table = tableMap.get(row.table_name);
		if (!table) {
			table = {
				name: row.table_name,
				columns: [],
			};
			tableMap.set(row.table_name, table);
		}

		table.columns.push({
			name: row.name,
			type: row.type,
			nullable: !row.notnull,
			default: formatDefaultValue(row.type, row.dflt_value),
			primary: Boolean(row.pk),
			unique: Boolean(row.is_unique),
			foreignKey:
				row.fk_table && row.fk_column && Number(row.fk_count) === 1
					? {
							table: row.fk_table,
							column: row.fk_column,
							onUpdate: row.fk_on_update ?? "no action",
							onDelete: row.fk_on_delete ?? "no action",
						}
					: undefined,
		} satisfies InferredColumn);

		if (
			row.fk_table &&
			row.fk_column &&
			row.fk_id !== undefined &&
			row.fk_seq !== undefined &&
			Number(row.fk_count) > 1
		) {
			const key = `${row.table_name}.${row.fk_id}`;
			let foreignKey = foreignKeyMap.get(key);
			if (!foreignKey) {
				foreignKey = {
					columns: [],
					table: row.fk_table,
					references: [],
					onUpdate: row.fk_on_update ?? "no action",
					onDelete: row.fk_on_delete ?? "no action",
				};
				foreignKeyMap.set(key, foreignKey);
				(table.foreignKeys ??= []).push(foreignKey);
			}

			foreignKey.columns[row.fk_seq] = row.name;
			foreignKey.references[row.fk_seq] = row.fk_column;
		}
	}

	const indexMap = new Map<string, InferredIndex>();

	for (const row of indexes) {
		const table = tableMap.get(row.table_name);
		if (!table) continue;

		const key = `${row.table_name}.${row.index_name}`;
		let index = indexMap.get(key);
		if (!index) {
			index = {
				name: row.index_name,
				columns: [],
				unique: Boolean(row.is_unique),
			};
			indexMap.set(key, index);
			(table.indexes ??= []).push(index);
		}

		index.columns[row.seqno] = row.column_name;
	}

	return Array.from(tableMap.values());
};

export default inferSchema;
