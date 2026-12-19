import type z from "zod";
import updateRequest from "../../../../services/requests/update-single.js";
import resolveActorUser from "../../../../services/users/helpers/resolve-actor-user.js";
import { startTransaction } from "../../../../utils/services/transactions/index.js";
import type {
	ServiceContext,
	ServiceResponse,
} from "../../../../utils/services/types.js";
import { runToolkitService } from "../../utils.js";
import { inputSchema } from "./schema.js";

/** Request details to change. Omitted details keep their values. */
export type ToolkitRequestsUpdateSingleInput = z.input<typeof inputSchema>;

/** Updates the request's title, description or reviewers without dismissing approvals. */
const updateSingle = (
	context: ServiceContext,
	input: ToolkitRequestsUpdateSingleInput,
): ServiceResponse<undefined> =>
	runToolkitService({
		schema: inputSchema,
		input,
		handler: async ({ actor, ...data }) => {
			await using tx = await startTransaction(context);

			const userRes = await resolveActorUser(tx.context, { actor });
			if (userRes.error) return userRes;

			const result = await updateRequest(tx.context, {
				...data,
				user: userRes.data,
				agentRunId: actor.agentRunId,
			});
			if (!result.error) await tx.commit();
			return result;
		},
		name: { key: "core.toolkit.requests.update-single.error.name" },
		message: { key: "core.toolkit.requests.update-single.error.message" },
	});

export default updateSingle;
