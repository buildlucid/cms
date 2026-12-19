import { createDraft, enableMapSet, finishDraft } from "immer";
import type { LucidErrorData } from "../../types/errors.js";
import runHandler from "../../utils/services/run-handler.js";
import { startTransaction } from "../../utils/services/transactions/index.js";
import type {
	ServiceContext,
	ServiceResponse,
} from "../../utils/services/types.js";
import { copy } from "../i18n/index.js";
import createToolkit from "../toolkit/create-toolkit.js";
import type { Toolkit } from "../toolkit/types.js";
import getHookKind from "./get-hook-kind.js";
import type {
	ExecuteHookData,
	HookData,
	HookOptions,
	HookPayload,
	HookServiceHandlers,
	TransformHookData,
} from "./types.js";

//* plugin transform events can carry Maps and Sets, which Immer only drafts with this enabled
enableMapSet();

type HookArguments<
	S extends keyof HookServiceHandlers,
	E extends keyof HookServiceHandlers[S],
> = HookPayload<S, E> & {
	context: ServiceContext;
	toolkit: Toolkit;
};

type MatchingHookHandler<
	S extends keyof HookServiceHandlers,
	E extends keyof HookServiceHandlers[S],
> = (
	args: HookArguments<S, E>,
) => HookData<S, E> | void | Promise<HookData<S, E> | void>;

const getOrderedHooks = <
	S extends keyof HookServiceHandlers,
	E extends keyof HookServiceHandlers[S],
>(
	options: HookOptions<S, E>,
) => {
	const hooks = [
		...options.config.hooks,
		...(options.collectionInstance?.config.hooks ?? []),
	];

	return hooks
		.filter(
			(hook) =>
				hook.service === options.service && hook.event === options.event,
		)
		.sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
		.map(
			// The service and event check selects the matching handler signature.
			(hook) => hook.handler as unknown as MatchingHookHandler<S, E>,
		);
};

/** Runs effects in order. With onError, each hook can fail independently. */
const executeEffectHooks = async <
	S extends keyof HookServiceHandlers,
	E extends keyof HookServiceHandlers[S],
>(
	hooks: MatchingHookHandler<S, E>[],
	context: ServiceContext,
	payload: HookPayload<S, E>,
	onError?: (error: LucidErrorData) => void,
): ServiceResponse<HookData<S, E>> => {
	const shared = onError
		? undefined
		: { ...payload, context, toolkit: createToolkit(context) };
	for (const handler of hooks) {
		if (shared) {
			const result = await runHandler(() => handler(shared));
			if (result.error) return result;
			continue;
		}

		await using tx = await startTransaction(context);
		const result = await runHandler(() =>
			handler({
				...payload,
				context: tx.context,
				toolkit: createToolkit(tx.context),
			}),
		);
		if (result.error) {
			await tx.rollback();
			onError?.(result.error);
		} else {
			await tx.commit();
		}
	}

	return {
		error: undefined,
		data: undefined as HookData<S, E>,
	};
};

/**
 * Passes a fresh data draft to each hook. Hooks can mutate the draft or return
 * replacement data, which becomes the next hook's input.
 */
const executeTransformHooks = async <
	S extends keyof HookServiceHandlers,
	E extends keyof HookServiceHandlers[S],
>(
	hooks: MatchingHookHandler<S, E>[],
	args: HookArguments<S, E>,
): ServiceResponse<TransformHookData<S, E>> => {
	let currentData = args.data as TransformHookData<S, E>;

	for (const handler of hooks) {
		const draft = createDraft(currentData);
		const result = await runHandler(() => handler({ ...args, data: draft }));
		if (result.error) return result;

		if (result.data === undefined || result.data === draft) {
			currentData = finishDraft(draft) as TransformHookData<S, E>;
			continue;
		}

		void finishDraft(draft);
		currentData = result.data as TransformHookData<S, E>;
	}

	return {
		error: undefined,
		data: currentData,
	};
};

/** Runs matching lifecycle hooks with helpers bound to the current transaction. */
const executeHooks = async <
	S extends keyof HookServiceHandlers,
	E extends keyof HookServiceHandlers[S],
>(
	context: ServiceContext,
	options: HookOptions<S, E>,
	payload: HookPayload<S, E>,
): ServiceResponse<ExecuteHookData<S, E>> => {
	const executionKind = getHookKind(
		options.config,
		options.service,
		String(options.event),
	);
	if (executionKind === undefined) {
		return {
			error: {
				type: "basic",
				status: 500,
				message: copy("server:core.hooks.event.not.found", {
					data: { event: `${options.service}.${String(options.event)}` },
				}),
			},
			data: undefined,
		};
	}

	const hooks = getOrderedHooks(options);

	if (hooks.length === 0) {
		return {
			error: undefined,
			data: (executionKind === "transform"
				? payload.data
				: undefined) as ExecuteHookData<S, E>,
		};
	}

	//* The runtime hook kind determines the return type, but TypeScript can't narrow the generic event.
	if (executionKind === "transform") {
		const args = { ...payload, context, toolkit: createToolkit(context) };
		return executeTransformHooks(hooks, args) as ServiceResponse<
			ExecuteHookData<S, E>
		>;
	}

	return executeEffectHooks(
		hooks,
		context,
		payload,
		options.onError,
	) as ServiceResponse<ExecuteHookData<S, E>>;
};

export default executeHooks;
