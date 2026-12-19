import type z from "zod";
import unapproveRequest from "../../../../services/requests/unapprove.js";
import resolveActorUser from "../../../../services/users/helpers/resolve-actor-user.js";
import { startTransaction } from "../../../../utils/services/transactions/index.js";
import type {
	ServiceContext,
	ServiceResponse,
} from "../../../../utils/services/types.js";
import { runToolkitService } from "../../utils.js";
import { inputSchema } from "./schema.js";

export type ToolkitRequestsUnapproveInput = z.input<typeof inputSchema>;

/** Withdraws the person's approval. Other approvals still count, but an approved request needs approving again. */
const unapprove = (
	context: ServiceContext,
	input: ToolkitRequestsUnapproveInput,
): ServiceResponse<undefined> =>
	runToolkitService({
		schema: inputSchema,
		input,
		handler: async ({ actor, ...data }) => {
			await using tx = await startTransaction(context);

			const userRes = await resolveActorUser(tx.context, { actor });
			if (userRes.error) return userRes;

			const result = await unapproveRequest(tx.context, {
				...data,
				user: userRes.data,
				agentRunId: actor.agentRunId,
			});
			if (!result.error) await tx.commit();
			return result;
		},
		name: { key: "core.toolkit.requests.unapprove.error.name" },
		message: { key: "core.toolkit.requests.unapprove.error.message" },
	});

export default unapprove;
