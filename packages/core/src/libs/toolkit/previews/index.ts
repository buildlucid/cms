import type { PreviewSession } from "../../../exports/types.js";
import type {
	ServiceContext,
	ServiceResponse,
} from "../../../utils/services/types.js";
import getState, {
	type ToolkitPreviewState,
	type ToolkitPreviewsGetStateInput,
} from "./get-state/index.js";
import resolve, { type ToolkitPreviewsResolveInput } from "./resolve/index.js";

export type ToolkitPreviews = {
	/** Reads the preview a frontend request's URL asks for, and keeps a preview's response out of caches. */
	getState: (
		input: ToolkitPreviewsGetStateInput,
	) => ServiceResponse<ToolkitPreviewState>;
	/** Validates a preview token and returns its runtime metadata. */
	resolve: (
		input: ToolkitPreviewsResolveInput,
	) => ServiceResponse<PreviewSession>;
};

export const createPreviewsToolkit = (
	context: ServiceContext,
): ToolkitPreviews => ({
	getState: (input) => getState(context, input),
	resolve: (input) => resolve(context, input),
});

export default createPreviewsToolkit;
