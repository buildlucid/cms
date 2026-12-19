import type z from "zod";
import completeRequest from "../../../../services/requests/complete.js";
import resolveActorUser from "../../../../services/users/helpers/resolve-actor-user.js";
import type { RequestExecutionReceipt } from "../../../../types/response.js";
import { startTransaction } from "../../../../utils/services/transactions/index.js";
import type {
	ServiceContext,
	ServiceResponse,
} from "../../../../utils/services/types.js";
import { runToolkitService } from "../../utils.js";
import { inputSchema } from "./schema.js";

/** An approved request to complete. */
export type ToolkitRequestsCompleteInput = z.input<typeof inputSchema>;

/** Queues an approved request for completion, returning its job ID while the job rechecks request state and the actor's permissions. */
const complete = (
	context: ServiceContext,
	input: ToolkitRequestsCompleteInput,
): ServiceResponse<RequestExecutionReceipt> =>
	runToolkitService({
		schema: inputSchema,
		input,
		handler: async ({ actor, ...data }) => {
			await using tx = await startTransaction(context);

			const userRes = await resolveActorUser(tx.context, { actor });
			if (userRes.error) return userRes;

			const result = await completeRequest(tx.context, {
				...data,
				user: userRes.data,
				agentRunId: actor.agentRunId,
			});
			if (!result.error) await tx.commit();
			return result;
		},
		name: { key: "core.toolkit.requests.complete.error.name" },
		message: { key: "core.toolkit.requests.complete.error.message" },
	});

export default complete;
