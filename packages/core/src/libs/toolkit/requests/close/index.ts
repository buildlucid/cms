import type z from "zod";
import type {
	ServiceContext,
	ServiceResponse,
} from "../../../../utils/services/types.js";
import { runToolkitService } from "../../utils.js";
import { inputSchema } from "./schema.js";

export type ToolkitRequestsCloseInput = z.input<typeof inputSchema>;

/** Closes a request without completing it, allowing it to be reopened later. */
const close = (
	context: ServiceContext,
	input: ToolkitRequestsCloseInput,
): ServiceResponse<undefined> =>
	runToolkitService({
		schema: inputSchema,
		input,
		handler: async ({ actor, ...data }) => {
			const [
				{ default: resolveActorUser },
				{ startTransaction },
				{ default: close },
			] = await Promise.all([
				import("../../../../services/users/helpers/resolve-actor-user.js"),
				import("../../../../utils/services/transactions/index.js"),
				import("../../../../services/requests/close.js"),
			]);

			await using tx = await startTransaction(context);

			const userRes = await resolveActorUser(tx.context, { actor });
			if (userRes.error) return userRes;

			const result = await close(tx.context, {
				...data,
				user: userRes.data,
				agentRunId: actor.agentRunId,
			});
			if (!result.error) await tx.commit();
			return result;
		},
		name: { key: "core.toolkit.requests.close.error.name" },
		message: { key: "core.toolkit.requests.close.error.message" },
	});

export default close;
