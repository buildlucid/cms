import {
	type DefaultError,
	MutationObserver,
	type MutationObserverResult,
	type MutationOptions,
	type QueryClient,
	useQueryClient,
} from "@tanstack/solid-query";
import {
	createEffect,
	createMemo,
	createSignal,
	onCleanup,
	untrack,
} from "solid-js";
import { memoFields } from "@/utils/memo-fields";

/**
 * TanStack Query's `useMutation`, read as plain values. Callbacks run as the mutation settles, and
 * `mutate` returns a promise of the data, which is safe to ignore.
 *
 * @example
 * ```ts
 * import { toast } from "@lucidcms/admin/utils";
 * import { useMutation } from "@lucidcms/admin/hooks";
 *
 * const rebuild = useMutation(() => ({
 * 	mutationFn: rebuildIndexes,
 * 	onSuccess: () => toast({ title: "Rebuilding", status: "success" }),
 * }));
 *
 * rebuild.mutate();
 * ```
 */
export const useMutation = <
	TData = unknown,
	TError = DefaultError,
	TVariables = void,
	TOnMutateResult = unknown,
>(
	options: () => MutationOptions<TData, TError, TVariables, TOnMutateResult>,
	queryClient?: () => QueryClient,
): MutationObserverResult<TData, TError, TVariables, TOnMutateResult> => {
	type Result = MutationObserverResult<
		TData,
		TError,
		TVariables,
		TOnMutateResult
	>;

	// ----------------------------------------
	// State & Hooks
	const client = useQueryClient(queryClient?.());
	const observer = new MutationObserver<
		TData,
		TError,
		TVariables,
		TOnMutateResult
	>(client, untrack(options));
	// oxlint-disable-next-line lucid/comments -- unowned writes error during computation
	// Observer notifications can arrive while Solid is computing, so the write must be owned.
	const [version, setVersion] = createSignal(0, { ownedWrite: true });

	// ----------------------------------------
	// Memos
	const result = createMemo((): Result => {
		version();
		return observer.getCurrentResult();
	});

	// ----------------------------------------
	// Functions
	const mutate: Result["mutate"] = (...[variables, mutateOptions]) => {
		const settled = observer.mutate(variables as TVariables, mutateOptions);
		// oxlint-disable-next-line lucid/comments -- removing catch causes unhandled rejections
		// Errors also land in `error`, so ignored promises mustn't be unhandled rejections. Awaiting it still rejects.
		settled.catch(() => undefined);
		return settled;
	};

	// ----------------------------------------
	// Effects
	onCleanup(
		observer.subscribe(() => {
			setVersion((value) => value + 1);
		}),
	);
	createEffect(
		options,
		(next) => {
			observer.setOptions(next);
		},
		{ defer: true },
	);

	// ----------------------------------------
	// Return
	return memoFields(result, { mutate, reset: observer.reset });
};
