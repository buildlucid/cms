import type z from "zod";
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
			const [
				{ default: resolveActorUser },
				{ startTransaction },
				{ default: updateSingle },
			] = await Promise.all([
				import("../../../../services/users/helpers/resolve-actor-user.js"),
				import("../../../../utils/services/transactions/index.js"),
				import("../../../../services/requests/update-single.js"),
			]);

			await using tx = await startTransaction(context);

			const userRes = await resolveActorUser(tx.context, { actor });
			if (userRes.error) return userRes;

			const result = await updateSingle(tx.context, {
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
