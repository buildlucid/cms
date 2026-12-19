import type z from "zod";
import getSingleRequest from "../../../../services/requests/get-single.js";
import resolveActorUser from "../../../../services/users/helpers/resolve-actor-user.js";
import type { RequestDetails } from "../../../../types/response.js";
import type {
	ServiceContext,
	ServiceResponse,
} from "../../../../utils/services/types.js";
import { runToolkitService } from "../../utils.js";
import { inputSchema } from "./schema.js";

/** A request to read, optionally as a user. */
export type ToolkitRequestsGetSingleInput = z.input<typeof inputSchema>;

/** Returns a request with its documents, activity, blockers, the actor's permissions and a review token. */
const getSingle = (
	context: ServiceContext,
	input: ToolkitRequestsGetSingleInput,
): ServiceResponse<RequestDetails> =>
	runToolkitService({
		schema: inputSchema,
		input,
		handler: async (data) => {
			const userRes = await resolveActorUser(context, { actor: data.actor });
			if (userRes.error) return userRes;

			return getSingleRequest(context, {
				id: data.id,
				user: userRes.data,
				agentRunId: data.actor.agentRunId,
			});
		},
		name: { key: "core.toolkit.requests.get-single.error.name" },
		message: { key: "core.toolkit.requests.get-single.error.message" },
	});

export default getSingle;
