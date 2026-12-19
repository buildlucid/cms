import type z from "zod";
import createComment from "../../../../../services/requests/create-comment.js";
import resolveActorUser from "../../../../../services/users/helpers/resolve-actor-user.js";
import { startTransaction } from "../../../../../utils/services/transactions/index.js";
import type {
	ServiceContext,
	ServiceResponse,
} from "../../../../../utils/services/types.js";
import { runToolkitService } from "../../../utils.js";
import { inputSchema } from "./schema.js";

/** A comment, or a reply to one. */
export type ToolkitRequestsCommentsCreateSingleInput = z.input<
	typeof inputSchema
>;

/** Adds a comment or reply, dismissing approvals only for top-level comments. */
const createSingle = (
	context: ServiceContext,
	input: ToolkitRequestsCommentsCreateSingleInput,
): ServiceResponse<{ id: number }> =>
	runToolkitService({
		schema: inputSchema,
		input,
		handler: async ({ actor, replyTo, ...data }) => {
			await using tx = await startTransaction(context);

			const userRes = await resolveActorUser(tx.context, { actor });
			if (userRes.error) return userRes;

			const result = await createComment(tx.context, {
				...data,
				parentId: replyTo,
				user: userRes.data,
				agentRunId: actor.agentRunId,
			});
			if (!result.error) await tx.commit();
			return result;
		},
		name: { key: "core.toolkit.requests.comments.create-single.error.name" },
		message: {
			key: "core.toolkit.requests.comments.create-single.error.message",
		},
	});

export default createSingle;
