import type z from "zod";
import type { CollectionDocumentKey } from "../../../../exports/types.js";
import createRequest from "../../../../services/requests/create-single.js";
import resolveActorUser from "../../../../services/users/helpers/resolve-actor-user.js";
import { startTransaction } from "../../../../utils/services/transactions/index.js";
import type {
	ServiceContext,
	ServiceResponse,
} from "../../../../utils/services/types.js";
import { runToolkitService } from "../../utils.js";
import type { ToolkitRequestDocument, ToolkitRequestType } from "../types.js";
import { inputSchema } from "./schema.js";

/** An update, publish, unpublish or delete request to open, with document fields typed for its type. */
export type ToolkitRequestsCreateSingleInput<
	K extends CollectionDocumentKey = CollectionDocumentKey,
> = {
	[TType in ToolkitRequestType]: Omit<
		z.input<typeof inputSchema>,
		"type" | "documents"
	> & {
		type: TType;
		documents: ToolkitRequestDocument<K, TType>[];
	};
}[ToolkitRequestType];

/** Opens an update, publish, unpublish or delete request for people to review. */
const createSingle = <K extends CollectionDocumentKey>(
	context: ServiceContext,
	input: ToolkitRequestsCreateSingleInput<K>,
): ServiceResponse<{ id: number }> =>
	runToolkitService({
		schema: inputSchema,
		input,
		handler: async ({ actor, ...data }) => {
			await using tx = await startTransaction(context);

			const userRes = await resolveActorUser(tx.context, { actor });
			if (userRes.error) return userRes;

			const result = await createRequest(tx.context, {
				...data,
				user: userRes.data,
				agentRunId: actor.agentRunId,
			});
			if (!result.error) await tx.commit();
			return result;
		},
		name: { key: "core.toolkit.requests.create-single.error.name" },
		message: { key: "core.toolkit.requests.create-single.error.message" },
	});

export default createSingle;
