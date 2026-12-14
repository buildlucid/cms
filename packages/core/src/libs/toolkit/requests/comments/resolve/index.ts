import type z from "zod";
import type {
	ServiceContext,
	ServiceResponse,
} from "../../../../../utils/services/types.js";
import { runToolkitService } from "../../../utils.js";
import { inputSchema } from "./schema.js";

/** A top-level comment to resolve, close or reopen. */
export type ToolkitRequestsCommentsResolveInput = z.input<typeof inputSchema>;

/** Resolves, closes or reopens a comment's thread on an open request. */
const resolve = (
	context: ServiceContext,
	input: ToolkitRequestsCommentsResolveInput,
): ServiceResponse<undefined> =>
	runToolkitService({
		schema: inputSchema,
		input,
		handler: async ({ actor, ...data }) => {
			const [
				{ default: resolveActorUser },
				{ startTransaction },
				{ default: updateCommentResolution },
			] = await Promise.all([
				import("../../../../../services/users/helpers/resolve-actor-user.js"),
				import("../../../../../utils/services/transactions/index.js"),
				import("../../../../../services/requests/update-comment-resolution.js"),
			]);

			await using tx = await startTransaction(context);

			const userRes = await resolveActorUser(tx.context, { actor });
			if (userRes.error) return userRes;

			const result = await updateCommentResolution(tx.context, {
				...data,
				user: userRes.data,
				agentRunId: actor.agentRunId,
			});
			if (!result.error) await tx.commit();
			return result;
		},
		name: { key: "core.toolkit.requests.comments.resolve.error.name" },
		message: { key: "core.toolkit.requests.comments.resolve.error.message" },
	});

export default resolve;
