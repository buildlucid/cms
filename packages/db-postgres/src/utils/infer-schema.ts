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
import formatOnDelete from "./format-on-delete.js";
import formatOnUpdate from "./format-on-update.js";
import formatType from "./format-type.js";

/** Uses PostgreSQL catalogs directly to avoid expensive information_schema joins on large schemas. */
const inferSchema = async (client: KyselyDb): Promise<InferredTable[]> => {
	const [{ rows: columns }, { rows: indexes }] = await Promise.all([
		sql<{
			table_name: string;
			name: string;
			type: ColumnDataType;
			notnull: boolean;
			dflt_value: string | null;
			pk: boolean;
			fk_table?: string;
			fk_id?: string;
			fk_seq?: number;
			fk_count?: number | string;
			fk_column?: string;
			fk_on_update?: OnUpdate;
			fk_on_delete?: OnDelete;
			is_unique: boolean;
		}>`
			WITH tables AS (
				SELECT table_class.oid, table_class.relname
				FROM pg_class table_class
				JOIN pg_namespace namespace
					ON namespace.oid = table_class.relnamespace
				WHERE namespace.nspname = 'public'
					AND table_class.relname LIKE 'lucid_%'
					AND table_class.relkind IN ('r', 'p')
			),
			foreign_keys AS (
				SELECT
					constraint_row.conrelid,
					key.attnum,
					constraint_row.conname AS constraint_id,
					(key.ordinality - 1)::int AS seq,
					cardinality(constraint_row.conkey) AS column_count,
					referenced_class.relname AS referenced_table,
					referenced_attribute.attname AS referenced_column,
					CASE constraint_row.confupdtype
						WHEN 'c' THEN 'CASCADE'
						WHEN 'n' THEN 'SET NULL'
						WHEN 'd' THEN 'SET DEFAULT'
						WHEN 'r' THEN 'RESTRICT'
						ELSE 'NO ACTION'
					END AS on_update,
					CASE constraint_row.confdeltype
						WHEN 'c' THEN 'CASCADE'
						WHEN 'n' THEN 'SET NULL'
						WHEN 'd' THEN 'SET DEFAULT'
						WHEN 'r' THEN 'RESTRICT'
						ELSE 'NO ACTION'
					END AS on_delete
				FROM pg_constraint constraint_row
				JOIN tables
					ON tables.oid = constraint_row.conrelid
				JOIN LATERAL unnest(constraint_row.conkey, constraint_row.confkey)
					WITH ORDINALITY AS key(attnum, referenced_attnum, ordinality)
					ON true
				JOIN pg_class referenced_class
					ON referenced_class.oid = constraint_row.confrelid
				JOIN pg_attribute referenced_attribute
					ON referenced_attribute.attrelid = constraint_row.confrelid
					AND referenced_attribute.attnum = key.referenced_attnum
				WHERE constraint_row.contype = 'f'
			)
			SELECT
				tables.relname AS table_name,
				attribute.attname AS name,
				format_type(attribute.atttypid, NULL) AS type,
				attribute.attnotnull AS notnull,
				CASE WHEN attribute.attgenerated = ''
					THEN pg_get_expr(column_default.adbin, column_default.adrelid)
				END AS dflt_value,
				EXISTS (
					SELECT 1 FROM pg_constraint primary_key
					WHERE primary_key.conrelid = tables.oid
						AND primary_key.contype = 'p'
						AND attribute.attnum = ANY (primary_key.conkey)
				) AS pk,
				EXISTS (
					SELECT 1 FROM pg_constraint unique_key
					WHERE unique_key.conrelid = tables.oid
						AND unique_key.contype = 'u'
						AND attribute.attnum = ANY (unique_key.conkey)
				) AS is_unique,
				fk.referenced_table AS fk_table,
				fk.constraint_id AS fk_id,
				fk.seq AS fk_seq,
				fk.column_count AS fk_count,
				fk.referenced_column AS fk_column,
				fk.on_update AS fk_on_update,
				fk.on_delete AS fk_on_delete
			FROM tables
			JOIN pg_attribute attribute
				ON attribute.attrelid = tables.oid
				AND attribute.attnum > 0
				AND NOT attribute.attisdropped
			LEFT JOIN pg_attrdef column_default
				ON column_default.adrelid = attribute.attrelid
				AND column_default.adnum = attribute.attnum
			LEFT JOIN foreign_keys fk
				ON fk.conrelid = tables.oid
				AND fk.attnum = attribute.attnum
			ORDER BY tables.relname, attribute.attnum
		`.execute(client),
		sql<{
			table_name: string;
			index_name: string;
			is_unique: boolean;
			seqno: number;
			column_name: string;
		}>`
			SELECT
				table_class.relname AS table_name,
				index_class.relname AS index_name,
				pg_index.indisunique AS is_unique,
				key_ordinal.ordinality - 1 AS seqno,
				attribute.attname AS column_name
			FROM pg_class table_class
			JOIN pg_namespace namespace
				ON namespace.oid = table_class.relnamespace
			JOIN pg_index
				ON pg_index.indrelid = table_class.oid
			JOIN pg_class index_class
				ON index_class.oid = pg_index.indexrelid
			JOIN LATERAL unnest(pg_index.indkey) WITH ORDINALITY AS key_ordinal(attnum, ordinality)
				ON true
			JOIN pg_attribute attribute
				ON attribute.attrelid = table_class.oid
				AND attribute.attnum = key_ordinal.attnum
			LEFT JOIN pg_constraint constraint_link
				ON constraint_link.conindid = pg_index.indexrelid
			WHERE namespace.nspname = 'public'
				AND table_class.relname LIKE 'lucid_%'
				AND table_class.relkind = 'r'
				AND pg_index.indisprimary = false
				AND constraint_link.oid IS NULL
			ORDER BY table_class.relname, index_class.relname, key_ordinal.ordinality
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

		const type = formatType(row.type, row.dflt_value);
		table.columns.push({
			name: row.name,
			type,
			nullable: !row.notnull,
			default: formatDefaultValue(type, row.dflt_value),
			primary: row.pk,
			unique: row.is_unique,
			foreignKey:
				row.fk_table && row.fk_column && Number(row.fk_count) === 1
					? {
							table: row.fk_table,
							column: row.fk_column,
							onUpdate: formatOnUpdate(row.fk_on_update),
							onDelete: formatOnDelete(row.fk_on_delete),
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
					onUpdate: formatOnUpdate(row.fk_on_update),
					onDelete: formatOnDelete(row.fk_on_delete),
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
				unique: row.is_unique,
			};
			indexMap.set(key, index);
			(table.indexes ??= []).push(index);
		}

		index.columns[row.seqno] = row.column_name;
	}

	return Array.from(tableMap.values());
};

export default inferSchema;
