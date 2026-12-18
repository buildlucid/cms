import type { LucidHonoContext, Toolkit } from "@lucidcms/core/types";
import type { SitePreview } from "../types.js";
import createPreviewErrorPage from "./create-preview-error-page.js";

/**
 * Reads the preview the request's URL asks for. A link that has expired or isn't valid gets a 401
 * page, which the toolkit's headers keep out of caches and search results like every preview.
 */
const readPreview = async (props: {
	hono: LucidHonoContext;
	toolkit: Toolkit;
}): Promise<{ preview: SitePreview | null } | { response: Response }> => {
	const { hono } = props;
	const result = await props.toolkit.previews.getState({
		url: hono.req.url,
		headers: { set: (name, value) => hono.header(name, value) },
	});

	if (result.error) {
		return {
			response: hono.html(createPreviewErrorPage(new URL(hono.req.url)), 401),
		};
	}
	return { preview: result.data.kind === "preview" ? result.data : null };
};

export default readPreview;
