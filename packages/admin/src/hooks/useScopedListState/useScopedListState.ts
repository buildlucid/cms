import {
	type Accessor,
	createEffect,
	createMemo,
	createSignal,
	untrack,
} from "solid-js";

interface ListQuery {
	/** Which query key the rows on screen belong to (see the admin `useQuery`). Query 6 keeps the same data object across keys, so this tells them apart. */
	dataHash: string | undefined;
	isLoading: boolean;
	isPlaceholderData: boolean;
	isSuccess: boolean;
}

/**
 * How a list that belongs to one record should show its query, such as a
 * drawer of one user's logins. Rows kept from the previous page, sort or filter
 * count as `stale`, and rows kept from another record count as `loading`.
 */
const useScopedListState = (query: ListQuery, scope: Accessor<unknown>) => {
	// ----------------------------------------
	// State
	const [settled, setSettled] = createSignal<{
		scope: unknown;
		hash: string | undefined;
	}>();

	// ----------------------------------------
	// Memos
	const inScope = createMemo(() => {
		const current = settled();
		return (
			current !== undefined &&
			current.scope === scope() &&
			current.hash === query.dataHash
		);
	});
	const loading = createMemo(
		() => query.isLoading || (query.isPlaceholderData && !inScope()),
	);
	const stale = createMemo(() => query.isPlaceholderData && inScope());

	// ----------------------------------------
	// Effects
	createEffect(
		() =>
			query.isSuccess && !query.isPlaceholderData
				? { scope: scope(), hash: query.dataHash }
				: undefined,
		(next) => {
			if (!next) return;
			if (untrack(settled)?.hash === next.hash) return;

			setSettled(next);
		},
	);

	return { loading, stale };
};

export default useScopedListState;
