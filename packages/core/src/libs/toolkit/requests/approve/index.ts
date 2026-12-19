import type z from "zod";
import approveRequest from "../../../../services/requests/approve.js";
import resolveActorUser from "../../../../services/users/helpers/resolve-actor-user.js";
import { startTransaction } from "../../../../utils/services/transactions/index.js";
import type {
	ServiceContext,
	ServiceResponse,
} from "../../../../utils/services/types.js";
import { runToolkitService } from "../../utils.js";
import { inputSchema } from "./schema.js";

/** The person approving, and the review they approve. */
export type ToolkitRequestsApproveInput = z.input<typeof inputSchema>;

/** Approves a request as a person, freezing its content and targets once it has the approvals it needs. */
const approve = (
	context: ServiceContext,
	input: ToolkitRequestsApproveInput,
): ServiceResponse<undefined> =>
	runToolkitService({
		schema: inputSchema,
		input,
		handler: async ({ actor, ...data }) => {
			await using tx = await startTransaction(context);

			const userRes = await resolveActorUser(tx.context, { actor });
			if (userRes.error) return userRes;

			const result = await approveRequest(tx.context, {
				...data,
				user: userRes.data,
				agentRunId: actor.agentRunId,
			});
			if (!result.error) await tx.commit();
			return result;
		},
		name: { key: "core.toolkit.requests.approve.error.name" },
		message: { key: "core.toolkit.requests.approve.error.message" },
	});

export default approve;
