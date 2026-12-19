import type { ServiceContext } from "../../../../utils/services/types.js";

/** Keep preview fallbacks private even when the toolkit rejects the input before reading content. */
const protectPreview = (
	context: ServiceContext,
	input: { preview?: string | null } | null | undefined,
) => {
	if (input?.preview != null) context.cache?.noStore();
};

export default protectPreview;
