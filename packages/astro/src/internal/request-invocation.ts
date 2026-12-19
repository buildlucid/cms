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
		page?: { tags: Set<string>; noStore: boolean };
		/** Astro rewrites can replace the request while retaining the same locals. */
		toolkits: WeakMap<Request, Promise<Toolkit>>;
	};
};

const finished = new WeakSet<object>();

const dropped =
	typeof FinalizationRegistry === "function"
		? new FinalizationRegistry<Promise<LucidInvocation>>((invocation) => {
				invocation.then((started) => started.destroy()).catch(() => {});
			})
		: undefined;

/** Shares an invocation on Astro's locals and a toolkit between components reading the same request. */
export const getRequestToolkit = (
	{ locals, request }: LucidAstroContext,
	host: Pick<HostedLucid, "createInvocation" | "pageCache">,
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
		state = {
			invocation,
			toolkits: new WeakMap(),
			page: host.pageCache ? { tags: new Set(), noStore: false } : undefined,
		};
		Object.defineProperty(target, invocationSymbol, {
			value: state,
			configurable: true,
		});
		dropped?.register(locals, invocation, locals);
		invocation.catch(() => {
			if (target[invocationSymbol]?.invocation !== invocation) return;
			dropped?.unregister(locals);
			delete target[invocationSymbol];
		});
	}

	const { invocation, toolkits, page } = state;
	const existing = toolkits.get(request);
	if (existing) return existing;

	const toolkit = invocation.then((current) => {
		if (!page) return current.getToolkit(request);
		return current.getToolkit(request, {
			tag: async (...tags) => {
				for (const tag of tags) page.tags.add(tag);
			},
			noStore: () => {
				if (page.noStore) return;
				page.noStore = true;
				host.pageCache?.disable();
			},
		});
	});
	toolkits.set(request, toolkit);
	toolkit.catch(() => toolkits.delete(request));
	return toolkit;
};

/** Returns the content dependencies read so far, including reads before a rewrite. */
export const getPageReads = (locals: object) => {
	const target: InvocationLocals = locals;
	return target[invocationSymbol]?.page;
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
