import type z from "zod";
import type { CollectionDocumentKey } from "../../../../../exports/types.js";
import type {
	ServiceContext,
	ServiceResponse,
} from "../../../../../utils/services/types.js";
import { runToolkitService } from "../../../utils.js";
import type { ToolkitRequestDocument } from "../../types.js";
import { inputSchema } from "./schema.js";

/** Documents to add to an update, publish, unpublish or delete request, with the fields its type takes. */
export type ToolkitRequestsDocumentsAddInput<
	K extends CollectionDocumentKey = CollectionDocumentKey,
> = Omit<z.input<typeof inputSchema>, "documents"> & {
	documents: ToolkitRequestDocument<K>[];
};

/** Adds documents to a request, capturing publish content and dismissing approvals. */
const add = <K extends CollectionDocumentKey>(
	context: ServiceContext,
	input: ToolkitRequestsDocumentsAddInput<K>,
): ServiceResponse<undefined> =>
	runToolkitService({
		schema: inputSchema,
		input,
		handler: async ({ actor, ...data }) => {
			const [
				{ default: resolveActorUser },
				{ startTransaction },
				{ default: addDocuments },
			] = await Promise.all([
				import("../../../../../services/users/helpers/resolve-actor-user.js"),
				import("../../../../../utils/services/transactions/index.js"),
				import("../../../../../services/requests/add-documents.js"),
			]);

			await using tx = await startTransaction(context);

			const userRes = await resolveActorUser(tx.context, { actor });
			if (userRes.error) return userRes;

			const result = await addDocuments(tx.context, {
				...data,
				user: userRes.data,
				agentRunId: actor.agentRunId,
			});
			if (!result.error) await tx.commit();
			return result;
		},
		name: { key: "core.toolkit.requests.documents.add.error.name" },
		message: { key: "core.toolkit.requests.documents.add.error.message" },
	});

export default add;
