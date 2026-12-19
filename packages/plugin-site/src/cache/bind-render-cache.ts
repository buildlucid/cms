import type { CacheDependencies, Toolkit } from "@lucidcms/core/types";
import type { RenderInfo } from "@lucidkiln/core";
import type { SiteState } from "../types.js";
import readCacheTagTokens from "./read-cache-tag-tokens.js";

type SiteRender = RenderInfo<SiteState>;
const tracked = new WeakMap<SiteRender, SiteRender>();

const fragmentState = (render: SiteRender) => {
	const { state } = render;
	const cache: CacheDependencies = {
		tag: async (...tags) => {
			try {
				render.tagCache(...tags);
				await readCacheTagTokens(state.context, tags);
			} catch (error) {
				cache.noStore();
				throw error;
			}
		},
		noStore: render.noStore,
	};
	const context = { ...state.context, cache };
	let toolkit: Toolkit | undefined;
	return {
		...state,
		context,
		query: null,
		get toolkit() {
			return (toolkit ??= context.createToolkit(context));
		},
	};
};

/** Give Kiln and the toolkit the same cache policy for the current fragment or ISR page. */
const bindRenderCache = (
	render: SiteRender,
	fragments: boolean,
): SiteRender => {
	const existing = tracked.get(render);
	if (existing) return existing;

	const state =
		fragments && render.cached ? fragmentState(render) : render.state;
	const { cache } = state.context;
	if (!cache) return render;

	const scoped = {
		...render,
		state,
		noStore: cache.noStore,
		tagCache: (...tags: string[]) => cache.tag(...tags).catch(() => {}),
	};
	tracked.set(render, scoped);
	return scoped;
};

export default bindRenderCache;
