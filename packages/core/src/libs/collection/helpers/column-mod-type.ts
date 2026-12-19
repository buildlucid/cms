import type DatabaseAdapter from "../../../libs/db/adapter-base.js";
import type { ModifyColumnOperation } from "../migration/types.js";

/**
 * Decides whether a column can be altered in place or must be dropped and re-created, which loses
 * its data. Altering needs adapter support and no change to the data type, unique or foreign key
 * constraints.
 */
const determineColumnModType = (
	modifications: ModifyColumnOperation,
	dbAdapter: DatabaseAdapter,
): "drop-and-add" | "alter" => {
	const needsRecreation =
		!dbAdapter.supports("alterColumn") ||
		modifications.changes.unique !== undefined ||
		modifications.changes.foreignKey !== undefined ||
		modifications.changes.type !== undefined;

	return needsRecreation ? "drop-and-add" : "alter";
};

export default determineColumnModType;
