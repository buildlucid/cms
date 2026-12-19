import {
	type DefaultedQueryObserverOptions,
	type DefaultError,
	type QueryClient,
	type QueryKey,
	QueryObserver,
	type QueryObserverOptions,
	type QueryObserverResult,
	useQueryClient,
} from "@tanstack/solid-query";
import { createMemo, untrack } from "solid-js";
import { type ObservedResult, observeQuery } from "./observe-query";
import { observerOptions } from "./observer-options";

/**
 * TanStack Query's `useQuery`, read as plain values. `data` is `undefined` until there's a result, and
 * `placeholderData: keepPreviousData` keeps the last result on screen while a new key loads.
 *
 * @example
 * ```ts
 * import { useQuery } from "@lucidcms/admin/hooks";
 * import { keepPreviousData } from "@tanstack/solid-query";
 *
 * const redirects = useQuery(() => ({
 * 	queryKey: ["redirects", page()],
 * 	queryFn: () => fetchRedirects(page()),
 * 	placeholderData: keepPreviousData,
 * }));
 * ```
 */
export const useQuery = <
	TQueryFnData = unknown,
	TError = DefaultError,
	TData = TQueryFnData,
	TQueryKey extends QueryKey = QueryKey,
>(
	options: () => QueryObserverOptions<
		TQueryFnData,
		TError,
		TData,
		TQueryFnData,
		TQueryKey
	>,
	queryClient?: () => QueryClient,
	// oxlint-disable-next-line lucid/comments -- declaration emit needs the explicit Query result type
	// written out, so declarations built on this hook can name Query's result type
): ObservedResult<QueryObserverResult<TData, TError>> => {
	const client = useQueryClient(queryClient?.());
	const defaulted = createMemo(
		(): DefaultedQueryObserverOptions<
			TQueryFnData,
			TError,
			TData,
			TQueryFnData,
			TQueryKey
		> => {
			const resolved = client.defaultQueryOptions(options());
			return { ...resolved, ...observerOptions(resolved.queryFn) };
		},
	);
	const observer = new QueryObserver<
		TQueryFnData,
		TError,
		TData,
		TQueryFnData,
		TQueryKey
	>(client, untrack(defaulted));

	return observeQuery(observer, defaulted);
};
