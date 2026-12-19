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
	// oxlint-disable-next-line lucid/comments -- needed for the loading state on key change
	// Report fetching from the first read after the key changes.
	_optimisticResults: "optimistic",
	// oxlint-disable-next-line lucid/comments -- tracked reads would re-run the computation
	// Keep query-function reads untracked when a fetch starts during computation.
	queryFn:
		queryFn === undefined || queryFn === skipToken
			? queryFn
			: (...args: TArgs) => untrack(() => queryFn(...args)),
});
