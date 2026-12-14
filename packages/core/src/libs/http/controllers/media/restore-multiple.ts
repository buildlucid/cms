import { createFactory } from "hono/factory";
import { controllerSchemas } from "../../../../schemas/media.js";
import { mediaServices } from "../../../../services/index.js";
import { LucidError } from "../../../../utils/errors/index.js";
import handleServiceResult from "../../../../utils/services/handle-service-result.js";
import { copy } from "../../../i18n/index.js";
import { Permissions } from "../../../permission/definitions.js";
import authenticate from "../../middleware/authenticate.js";
import permissions from "../../middleware/permissions.js";
import validateCsrf from "../../middleware/validate-csrf.js";
import validate from "../../middleware/validate.js";
import openApi from "../../openapi/index.js";
import createServiceContext from "../../utils/create-service-context.js";

const factory = createFactory();

const restoreMultipleController = factory.createHandlers(
	openApi.describeRoute(() => ({
		description: "Restore multiple media items by IDs.",
		tags: ["media"],
		summary: "Restore Multiple Media",
		responses: openApi.responses(),
		requestBody: openApi.requestBody(controllerSchemas.restoreMultiple.body),
		parameters: openApi.parameters({
			headers: { csrf: true },
		}),
	})),
	validateCsrf(),
	authenticate(),
	permissions([Permissions.MediaUpdate]),
	validate("json", controllerSchemas.restoreMultiple.body),
	async (c) => {
		const { ids } = c.req.valid("json");
		const context = createServiceContext(c);

		const restoreRes = await handleServiceResult(
			mediaServices.restoreMultiple(context, {
				ids,
				actor: { type: "user", user: c.get("auth") },
				userId: c.get("auth").id,
			}),
			{
				defaultError: {
					type: "basic",
					name: copy("server:core.routes.media.update.error.name"),
					message: copy("server:core.routes.media.update.error.message"),
				},
			},
		);
		if (restoreRes.error) throw new LucidError(restoreRes.error);

		c.status(204);
		return c.body(null);
	},
);

export default restoreMultipleController;
