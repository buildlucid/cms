import { createFactory } from "hono/factory";
import { controllerSchemas } from "../../../../schemas/documents.js";
import { documentServices } from "../../../../services/index.js";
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

const deleteSinglePermanentlyController = factory.createHandlers(
	openApi.describeRoute(() => ({
		description:
			"Permanently delete a single document by ID. The document must be soft-deleted first before it can be permanently deleted.",
		tags: ["documents"],
		summary: "Delete Document Permanently",
		responses: openApi.responses(),
		parameters: openApi.parameters({
			params: controllerSchemas.deleteSinglePermanently.params,
			headers: {
				csrf: true,
			},
		}),
	})),
	validateCsrf(),
	authenticate(),
	validate("param", controllerSchemas.deleteSinglePermanently.params),
	collectionPermissions("delete"),
	async (c) => {
		const { collectionKey, id } = c.req.valid("param");
		const context = createServiceContext(c);

		const deleteSinglePermanently = await handleServiceResult(
			documentServices.deleteSinglePermanently(context, {
				id: Number.parseInt(id, 10),
				collectionKey: collectionKey,
				userId: c.get("auth").id,
			}),
			{
				defaultError: {
					type: "basic",
					name: copy("server:core.routes.document.delete.error.name"),
					message: copy("server:core.routes.document.delete.error.message"),
				},
			},
		);
		if (deleteSinglePermanently.error) {
			throw new LucidError(deleteSinglePermanently.error);
		}

		c.status(204);
		return c.body(null);
	},
);

export default deleteSinglePermanentlyController;
