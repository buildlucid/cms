import {
	builderPreviewContext,
	previewParams,
} from "@lucidcms/client/contract";
import type {
	ServiceContext,
	ServiceResponse,
} from "../../../../utils/services/types.js";
import { runToolkitService } from "../../utils.js";
import { inputSchema } from "./schema.js";
import type {
	ToolkitPreviewResponseHeaders,
	ToolkitPreviewState,
	ToolkitPreviewsGetStateInput,
} from "./types.js";

export type * from "./types.js";

/** Keeps a preview response out of shared caches and search results, and its URL out of other sites' referrers. */
const setPreviewResponseHeaders = async (
	headers?: ToolkitPreviewResponseHeaders,
) => {
	if (!headers) return;

	await Promise.all([
		headers.set("Cache-Control", "private, no-store"),
		headers.set("Pragma", "no-cache"),
		headers.set("Referrer-Policy", "no-referrer"),
		headers.set("X-Robots-Tag", "noindex, nofollow"),
	]);
};

/**
 * Reads the preview a request's URL asks for. The `preview` parameter is the only thing that marks
 * a preview, so shared caches that key on the URL never mix previews with published pages.
 */
const getState = async (
	context: ServiceContext,
	input: ToolkitPreviewsGetStateInput,
): ServiceResponse<ToolkitPreviewState> => {
	return runToolkitService({
		schema: inputSchema,
		input,
		handler: async (data): ServiceResponse<ToolkitPreviewState> => {
			const url = new URL(data.url);
			if (!url.searchParams.has(previewParams.token)) {
				return {
					error: undefined,
					data: { kind: "published" },
				};
			}

			//* set before resolving, so a link that fails is kept out of caches too
			await setPreviewResponseHeaders(data.headers);

			const { default: resolvePreviewSession } =
				await import("../../../../services/preview-sessions/resolve.js");
			const token = url.searchParams.get(previewParams.token) ?? "";
			const previewRes = await resolvePreviewSession(context, { token });
			if (previewRes.error) return previewRes;

			return {
				error: undefined,
				data: {
					kind: "preview",
					token,
					mode: previewRes.data.mode,
					expiresAt: previewRes.data.expiresAt,
					entry: previewRes.data.entry,
					builder:
						url.searchParams.get(previewParams.context) ===
						builderPreviewContext,
				},
			};
		},
		name: {
			key: "core.toolkit.preview.resolve.error.name",
			defaultMessage: "Preview Toolkit Error",
		},
		message: {
			key: "core.toolkit.preview.resolve.error.message",
			defaultMessage: "Lucid toolkit could not handle the preview.",
		},
	});
};

export default getState;
