import type z from "zod";
import acknowledgeRequest from "../../../../services/requests/acknowledge.js";
import resolveActorUser from "../../../../services/users/helpers/resolve-actor-user.js";
import { startTransaction } from "../../../../utils/services/transactions/index.js";
import type {
	ServiceContext,
	ServiceResponse,
} from "../../../../utils/services/types.js";
import { runToolkitService } from "../../utils.js";
import type { ToolkitRequestTarget } from "../types.js";
import { inputSchema } from "./schema.js";

/** Targets to acknowledge, as they were when the request was read. */
export type ToolkitRequestsAcknowledgeInput = z.input<typeof inputSchema>;

/** Acknowledges targets someone else published to since the request was opened, so it can be approved. */
const acknowledge = (
	context: ServiceContext,
	input: ToolkitRequestsAcknowledgeInput,
): ServiceResponse<{ targets: ToolkitRequestTarget[] }> =>
	runToolkitService({
		schema: inputSchema,
		input,
		handler: async ({ actor, ...data }) => {
			await using tx = await startTransaction(context);

			const userRes = await resolveActorUser(tx.context, { actor });
			if (userRes.error) return userRes;

			const result = await acknowledgeRequest(tx.context, {
				...data,
				user: userRes.data,
				agentRunId: actor.agentRunId,
			});
			if (!result.error) await tx.commit();
			return result;
		},
		name: { key: "core.toolkit.requests.acknowledge.error.name" },
		message: { key: "core.toolkit.requests.acknowledge.error.message" },
	});

export default acknowledge;
