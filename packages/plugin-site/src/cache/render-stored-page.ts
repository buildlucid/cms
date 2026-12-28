import { deferIslands } from "@lucidkiln/core";
import { HTML_CONTENT_TYPE, ISLANDS_URL } from "../constants.js";
import type { Site } from "../site/create-site-loader.js";
import renderOptions from "../site/render-options.js";
import type { PageStore, SitePage, SiteState } from "../types.js";
import type { StoredPage } from "./read-stored-page.js";
import saveStoredPage from "./save-stored-page.js";
import trackContentReads from "./track-content-reads.js";

export type RenderedPage =
	| (StoredPage & {
			/** What the runtime needs to keep the page itself. */
			shared?: { tags: string[]; renderStartedAt: number };
	  })
	| { noStore: true; body: string; contentType: string };

const renderStoredPage = async (props: {
	site: Site;
	page: SitePage;
	store: PageStore;
	params: Record<string, string>;
	state: SiteState;
	signal: AbortSignal;
	onNoStore: () => void;
}): Promise<RenderedPage> => {
	const renderStartedAt = Date.now();
	const { state, site, signal, store } = props;
	const bypass = store.type === "runtime" && store.bypass;
	const tracked = await trackContentReads(
		state.context,
		store.type,
		props.onNoStore,
	);
	if (bypass) tracked.cache.noStore();
	const context = { ...state.context, cache: tracked.cache };
	const options = renderOptions({
		...state,
		context,
		toolkit: context.createToolkit(context),
	});
	const islands = deferIslands({ url: ISLANDS_URL, query: true });
	const data = { route: { path: state.path, params: props.params } };
	const { template, contentType } = props.page;

	let rendered = await site.freshKiln.render(template, data, {
		...options,
		islands: bypass ? undefined : islands,
		signal,
	});
	const tokens = await tracked.getTokens();
	if (!tokens && Object.keys(islands.manifest).length) {
		rendered = await site.freshKiln.render(template, data, {
			...options,
			signal,
		});
	}
	signal.throwIfAborted();
	const body =
		contentType === HTML_CONTENT_TYPE ? site.finishPage(rendered) : rendered;
	if (!tokens) return { noStore: true, body, contentType };

	const page = await saveStoredPage({
		context: state.context,
		store,
		page: { body, contentType, tokens },
		islands: islands.manifest,
		revalidate: props.page.revalidate,
	});
	if (store.type === "kv") return page;

	return { ...page, shared: { tags: [...tracked.tags], renderStartedAt } };
};

export default renderStoredPage;
