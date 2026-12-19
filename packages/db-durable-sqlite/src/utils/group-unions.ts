import { SelectQueryNode, SelectionNode, SetOperationNode } from "kysely";
import { MAX_COMPOUND_SELECTS } from "../constants.js";

/** Group UNION ALL branches under SELECT * FROM (...) so ordering and pagination stay on the outer query. */
const groupUnions = (query: SelectQueryNode): SelectQueryNode => {
	const operations = query.setOperations;
	// oxlint-disable-next-line lucid/comments -- the first SELECT uses one of five compound query slots
	// The first SELECT already takes one of the five slots in a compound query.
	if (!operations || operations.length < MAX_COMPOUND_SELECTS) return query;
	if (operations.some((op) => op.operator !== "union" || !op.all)) {
		return query;
	}

	const groups: SetOperationNode[] = [];
	for (let i = 0; i < operations.length; i += MAX_COMPOUND_SELECTS) {
		const [first, ...rest] = operations.slice(i, i + MAX_COMPOUND_SELECTS);
		if (!first || !SelectQueryNode.is(first.expression)) return query;
		if (!rest.length) {
			groups.push(first);
			continue;
		}

		const union = SelectQueryNode.cloneWithSetOperations(
			first.expression,
			rest,
		);
		const group = SelectQueryNode.cloneWithSelections(
			SelectQueryNode.createFrom([union]),
			[SelectionNode.createSelectAll()],
		);
		groups.push(SetOperationNode.create("union", group, true));
	}
	return groupUnions({ ...query, setOperations: groups });
};

export default groupUnions;
