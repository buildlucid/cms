import { LucidError } from "@lucidcms/core/runtime";
import type {
	HostedLucid,
	LucidInvocation,
	Toolkit,
} from "@lucidcms/core/types";
import type { LucidAstroContext } from "../types.js";

const invocationSymbol = Symbol.for("@lucidcms/astro:invocation");

type InvocationLocals = {
	[invocationSymbol]?: {
		invocation: Promise<LucidInvocation>;
		/** Astro rewrites can replace the request while retaining the same locals. */
		toolkits: WeakMap<Request, Promise<Toolkit>>;
	};
};

/** Finished requests cannot start new invocations. */
const finished = new WeakSet<object>();

/** Cleans up when Astro discards an unread response. */
const dropped =
	typeof FinalizationRegistry === "function"
		? new FinalizationRegistry<Promise<LucidInvocation>>((invocation) => {
				invocation.then((started) => started.destroy()).catch(() => {});
			})
		: undefined;

/** Shares an invocation on Astro's locals and a toolkit between components reading the same request. */
export const getRequestToolkit = (
	{ locals, request }: LucidAstroContext,
	host: Pick<HostedLucid, "createInvocation">,
) => {
	if (finished.has(locals)) {
		return Promise.reject(
			new LucidError({
				message:
					"This request's response has finished, so it can no longer use Lucid's toolkit.",
			}),
		);
	}

	const target: InvocationLocals = locals;
	let state = target[invocationSymbol];
	if (!state) {
		const invocation = host.createInvocation();
		state = { invocation, toolkits: new WeakMap() };
		Object.defineProperty(target, invocationSymbol, {
			value: state,
			configurable: true,
		});
		dropped?.register(locals, invocation, locals);
		// A failed start can be retried, including by Astro's error page.
		invocation.catch(() => {
			if (target[invocationSymbol]?.invocation !== invocation) return;
			dropped?.unregister(locals);
			delete target[invocationSymbol];
		});
	}

	const { invocation, toolkits } = state;
	const existing = toolkits.get(request);
	if (existing) return existing;

	const toolkit = invocation.then((current) => current.getToolkit(request));
	toolkits.set(request, toolkit);
	toolkit.catch(() => toolkits.delete(request));
	return toolkit;
};

/** Returns whether the current Astro request created an invocation. */
export const hasRequestInvocation = (locals: object) =>
	invocationSymbol in locals;

/** Destroys the invocation the current Astro request created, if any. */
export const destroyRequestInvocation = async (locals: object) => {
	const target: InvocationLocals = locals;
	const state = target[invocationSymbol];
	if (!state) return;

	dropped?.unregister(locals);
	delete target[invocationSymbol];
	await (await state.invocation.catch(() => undefined))?.destroy();
};

/** Destroys the request's invocation once its response has finished, and stops components still rendering from starting another. */
export const finishRequestInvocation = (locals: object) => {
	finished.add(locals);
	return destroyRequestInvocation(locals);
};
