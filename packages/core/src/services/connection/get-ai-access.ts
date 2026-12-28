import type { AiAccessFeature } from "../../types/response.js";
import type { ServiceFn } from "../../utils/services/types.js";
import status, { type ConnectionCheck } from "./status.js";

/** Returns only the AI features confirmed for the current connection. */
const getAiAccess: ServiceFn<
	[ConnectionCheck?],
	readonly AiAccessFeature[]
> = async (context, options) => {
	const current = await status(context, options);
	if (current.error) return current;
	return { error: undefined, data: current.data.ai?.features ?? [] };
};

export default getAiAccess;
