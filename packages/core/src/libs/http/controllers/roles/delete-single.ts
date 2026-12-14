import { createFactory } from "hono/factory";
import { controllerSchemas } from "../../../../schemas/roles.js";
import { roleServices } from "../../../../services/index.js";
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

const deleteSingleController = factory.createHandlers(
	openApi.describeRoute(() => ({
		description: "Delete a single role based on the given role ID.",
		tags: ["roles"],
		summary: "Delete Role",

		responses: openApi.responses(),
		parameters: openApi.parameters({
			params: controllerSchemas.deleteSingle.params,
			headers: {
				csrf: true,
			},
		}),
	})),
	validateCsrf(),
	authenticate(),
	permissions([Permissions.RolesDelete]),
	validate("param", controllerSchemas.deleteSingle.params),
	async (c) => {
		const { id } = c.req.valid("param");
		const context = createServiceContext(c);

		const deleteSingle = await handleServiceResult(
			roleServices.deleteSingle(context, {
				id: Number.parseInt(id, 10),
				auth: c.get("auth"),
			}),
			{
				defaultError: {
					type: "basic",
					name: copy("server:core.routes.roles.delete.error.name"),
					message: copy("server:core.routes.roles.delete.error.message"),
				},
			},
		);
		if (deleteSingle.error) throw new LucidError(deleteSingle.error);

		c.status(204);
		return c.body(null);
	},
);

export default deleteSingleController;
