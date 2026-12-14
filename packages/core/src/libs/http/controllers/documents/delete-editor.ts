import { createFactory } from "hono/factory";
import { controllerSchemas } from "../../../../schemas/documents.js";
import { documentEditorServices } from "../../../../services/index.js";
import { LucidError } from "../../../../utils/errors/index.js";
import handleServiceResult from "../../../../utils/services/handle-service-result.js";
import { copy } from "../../../i18n/index.js";
import authenticate from "../../middleware/authenticate.js";
import collectionPermissions from "../../middleware/collection-permissions.js";
import validateCsrf from "../../middleware/validate-csrf.js";
import validate from "../../middleware/validate.js";
import openApi from "../../openapi/index.js";
import createServiceContext from "../../utils/create-service-context.js";

const factory = createFactory();

const deleteEditorController = factory.createHandlers(
	openApi.describeRoute(() => ({
		description:
			"Records that a browser tab closed a document in the editor, letting go of any hold it had.",
		tags: ["documents"],
		summary: "Delete Document Editor",
		responses: openApi.responses(),
		parameters: openApi.parameters({
			params: controllerSchemas.deleteEditor.params,
			headers: {
				csrf: true,
			},
		}),
	})),
	validateCsrf(),
	authenticate(),
	validate("param", controllerSchemas.deleteEditor.params),
	collectionPermissions("read"),
	async (c) => {
		const { collectionKey, id, tabId } = c.req.valid("param");
		const context = createServiceContext(c);

		const left = await handleServiceResult(
			documentEditorServices.leave(context, {
				collectionKey,
				documentId: Number.parseInt(id, 10),
				tabId,
				userId: c.get("auth").id,
			}),
			{
				defaultError: {
					type: "basic",
					name: copy("server:core.routes.document.editors.error.name"),
					message: copy("server:core.routes.document.editors.error.message"),
				},
			},
		);
		if (left.error) throw new LucidError(left.error);

		c.status(204);
		return c.body(null);
	},
);

export default deleteEditorController;
