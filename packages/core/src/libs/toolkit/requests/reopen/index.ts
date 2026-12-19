import type z from "zod";
import reopenRequest from "../../../../services/requests/reopen.js";
import resolveActorUser from "../../../../services/users/helpers/resolve-actor-user.js";
import { startTransaction } from "../../../../utils/services/transactions/index.js";
import type {
	ServiceContext,
	ServiceResponse,
} from "../../../../utils/services/types.js";
import { runToolkitService } from "../../utils.js";
import { inputSchema } from "./schema.js";

export type ToolkitRequestsReopenInput = z.input<typeof inputSchema>;

/** Reopens a closed request, dismissing any earlier approval as content may have changed. */
const reopen = (
	context: ServiceContext,
	input: ToolkitRequestsReopenInput,
): ServiceResponse<undefined> =>
	runToolkitService({
		schema: inputSchema,
		input,
		handler: async ({ actor, ...data }) => {
			await using tx = await startTransaction(context);

			const userRes = await resolveActorUser(tx.context, { actor });
			if (userRes.error) return userRes;

			const result = await reopenRequest(tx.context, {
				...data,
				user: userRes.data,
				agentRunId: actor.agentRunId,
			});
			if (!result.error) await tx.commit();
			return result;
		},
		name: { key: "core.toolkit.requests.reopen.error.name" },
		message: { key: "core.toolkit.requests.reopen.error.message" },
	});

export default reopen;
