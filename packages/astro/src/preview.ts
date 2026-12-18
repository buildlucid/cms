import getToolkit from "./toolkit.js";
import type { LucidAstroContext } from "./types.js";

type LucidAstroPreviewContext = LucidAstroContext & {
	url: URL;
	/** A page's response, whose headers keep previews out of caches and search results. */
	response?: { headers: Headers };
};

/**
 * Reads the preview a request's URL asks for, in an Astro project using the Lucid integration. Pass
 * its `token` to toolkit reads. Only the `preview` query parameter marks a preview, so caches keyed
 * on the URL keep previews apart from published pages.
 */
const getPreview = async (context: LucidAstroPreviewContext) => {
	const toolkit = await getToolkit(context);
	const { response } = context;
	return toolkit.previews.getState({
		url: context.url,
		headers: response && {
			set: (name, value) => response.headers.set(name, value),
		},
	});
};

export default getPreview;
