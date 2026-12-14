import type z from "zod";
import type {
	ServiceContext,
	ServiceResponse,
} from "../../../../../utils/services/types.js";
import { runToolkitService } from "../../../utils.js";
import { inputSchema } from "./schema.js";

export type ToolkitRequestsCommentsDeleteSingleInput = z.input<
	typeof inputSchema
>;

/** Deletes the actor's comment and replies, allowing super admins and the system to moderate only without an agent. */
const deleteSingle = (
	context: ServiceContext,
	input: ToolkitRequestsCommentsDeleteSingleInput,
): ServiceResponse<undefined> =>
	runToolkitService({
		schema: inputSchema,
		input,
		handler: async ({ actor, ...data }) => {
			const [
				{ default: resolveActorUser },
				{ startTransaction },
				{ default: deleteComment },
			] = await Promise.all([
				import("../../../../../services/users/helpers/resolve-actor-user.js"),
				import("../../../../../utils/services/transactions/index.js"),
				import("../../../../../services/requests/delete-comment.js"),
			]);

			await using tx = await startTransaction(context);

			const userRes = await resolveActorUser(tx.context, { actor });
			if (userRes.error) return userRes;

			const result = await deleteComment(tx.context, {
				...data,
				user: userRes.data,
				agentRunId: actor.agentRunId,
			});
			if (!result.error) await tx.commit();
			return result;
		},
		name: { key: "core.toolkit.requests.comments.delete-single.error.name" },
		message: {
			key: "core.toolkit.requests.comments.delete-single.error.message",
		},
	});

export default deleteSingle;
