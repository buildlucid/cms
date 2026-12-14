import type z from "zod";
import type {
	ServiceContext,
	ServiceResponse,
} from "../../../../../utils/services/types.js";
import { runToolkitService } from "../../../utils.js";
import { inputSchema } from "./schema.js";

export type ToolkitRequestsCommentsUpdateSingleInput = z.input<
	typeof inputSchema
>;

/** Rewrites the actor's own comment or reply, restricting agent comments to their original agent identity. */
const updateSingle = (
	context: ServiceContext,
	input: ToolkitRequestsCommentsUpdateSingleInput,
): ServiceResponse<undefined> =>
	runToolkitService({
		schema: inputSchema,
		input,
		handler: async ({ actor, ...data }) => {
			const [
				{ default: resolveActorUser },
				{ startTransaction },
				{ default: updateComment },
			] = await Promise.all([
				import("../../../../../services/users/helpers/resolve-actor-user.js"),
				import("../../../../../utils/services/transactions/index.js"),
				import("../../../../../services/requests/update-comment.js"),
			]);

			await using tx = await startTransaction(context);

			const userRes = await resolveActorUser(tx.context, { actor });
			if (userRes.error) return userRes;

			const result = await updateComment(tx.context, {
				...data,
				user: userRes.data,
				agentRunId: actor.agentRunId,
			});
			if (!result.error) await tx.commit();
			return result;
		},
		name: { key: "core.toolkit.requests.comments.update-single.error.name" },
		message: {
			key: "core.toolkit.requests.comments.update-single.error.message",
		},
	});

export default updateSingle;
