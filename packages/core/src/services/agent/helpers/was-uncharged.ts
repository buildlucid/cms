import { AiGenerationsRepository } from "../../../libs/repositories/index.js";
import type { ServiceContext } from "../../../utils/services/types.js";

/** Reads the last known outcome without resubmitting the paid request. */
export const getPaidRequestStatus = async (
	context: ServiceContext,
	requestId: string,
) => {
	const AiGenerations = new AiGenerationsRepository(context.db);
	const usage = await AiGenerations.selectSingleByRequestId({
		requestId,
		select: ["status"],
	});
	return usage.data?.status;
};

/** Only settled, uncharged requests can safely be retried with a new billing key. */
const wasUncharged = async (context: ServiceContext, requestId: string) =>
	(await getPaidRequestStatus(context, requestId)) === "failed";

export default wasUncharged;
