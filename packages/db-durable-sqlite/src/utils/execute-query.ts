/** Reads and RETURNING statements only need the cursor. SQLite's changes() excludes index and trigger writes. */
const executeQuery = (
	sql: SqlStorage,
	statement: string,
	parameters: SqlStorageValue[],
) => {
	const cursor = sql.exec(statement, ...parameters);
	const rows = cursor.toArray();
	if (cursor.columnNames.length) return { rows };

	const { changes, id } = sql
		.exec<{ changes: number; id: number }>(
			"select changes() as changes, last_insert_rowid() as id",
		)
		.one();
	return { rows, numAffectedRows: BigInt(changes), insertId: BigInt(id) };
};

export default executeQuery;
