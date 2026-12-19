import type z from "zod";
import getRequestDocumentId from "../../../../../services/requests/helpers/get-request-document-id.js";
import removeDocument from "../../../../../services/requests/remove-document.js";
import resolveActorUser from "../../../../../services/users/helpers/resolve-actor-user.js";
import { startTransaction } from "../../../../../utils/services/transactions/index.js";
import type {
	ServiceContext,
	ServiceResponse,
} from "../../../../../utils/services/types.js";
import { runToolkitService } from "../../../utils.js";
import { inputSchema } from "./schema.js";

export type ToolkitRequestsDocumentsRemoveInput = z.input<typeof inputSchema>;

/** Removes a document and its captured content while keeping at least one document in the request. */
const remove = (
	context: ServiceContext,
	input: ToolkitRequestsDocumentsRemoveInput,
): ServiceResponse<undefined> =>
	runToolkitService({
		schema: inputSchema,
		input,
		handler: async ({ actor, ...data }) => {
			await using tx = await startTransaction(context);

			const userRes = await resolveActorUser(tx.context, { actor });
			if (userRes.error) return userRes;

			const documentRes = await getRequestDocumentId(tx.context, {
				...data,
				user: userRes.data,
			});
			if (documentRes.error) return documentRes;

			const result = await removeDocument(tx.context, {
				id: data.id,
				requestDocumentId: documentRes.data,
				user: userRes.data,
				agentRunId: actor.agentRunId,
			});
			if (!result.error) await tx.commit();
			return result;
		},
		name: { key: "core.toolkit.requests.documents.remove.error.name" },
		message: { key: "core.toolkit.requests.documents.remove.error.message" },
	});

export default remove;
