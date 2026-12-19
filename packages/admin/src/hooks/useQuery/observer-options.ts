import { type SkipToken, skipToken } from "@tanstack/solid-query";
import { untrack } from "solid-js";

type QueryFn<TArgs extends unknown[], TResult> =
	| ((...args: TArgs) => TResult)
	| SkipToken
	| undefined;

export const observerOptions = <TArgs extends unknown[], TResult>(
	queryFn: QueryFn<TArgs, TResult>,
): {
	_optimisticResults: "optimistic";
	queryFn: QueryFn<TArgs, TResult>;
} => ({
	// oxlint-disable-next-line lucid/comments -- first read after a key change must report fetching
	// Report fetching from the first read after the key changes.
	_optimisticResults: "optimistic",
	// oxlint-disable-next-line lucid/comments -- query function reads must stay untracked
	// Keep query-function reads untracked when a fetch starts during computation.
	queryFn:
		queryFn === undefined || queryFn === skipToken
			? queryFn
			: (...args: TArgs) => untrack(() => queryFn(...args)),
});
