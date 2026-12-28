const ownStatement =
	/^(?:select\b|(?:insert(?: or \w+)? into|update|delete from) "(?:lucid|plugin)_)[^;]*$/i;

/** True unless a statement only reads, or writes to one of Lucid's or a plugin's tables. Both mark their own content changes, and other tables have nothing to mark theirs. */
const mayWriteCustomTables = (statement: string) =>
	!ownStatement.test(statement);

export default mayWriteCustomTables;
