import { createFactory } from "hono/factory";
import { connectionServices } from "../../../../services/index.js";
import { LucidError } from "../../../../utils/errors/index.js";
import handleServiceResult from "../../../../utils/services/handle-service-result.js";
import { copy } from "../../../i18n/index.js";
import { Permissions } from "../../../permission/definitions.js";
import authenticate from "../../middleware/authenticate.js";
import permissions from "../../middleware/permissions.js";
import validateCsrf from "../../middleware/validate-csrf.js";
import openApi from "../../openapi/index.js";
import createServiceContext from "../../utils/create-service-context.js";

const factory = createFactory();

const disconnectController = factory.createHandlers(
	openApi.describeRoute(() => ({
		description:
			"Revokes the refresh token before clearing the local OAuth grant.",
		tags: ["connection"],
		summary: "Disconnect from Lucid",
		responses: openApi.responses(),
		parameters: openApi.parameters({
			headers: { csrf: true },
		}),
	})),
	validateCsrf(),
	authenticate(),
	permissions([Permissions.ConnectionUpdate]),
	async (c) => {
		const context = createServiceContext(c);
		const result = await handleServiceResult(
			connectionServices.disconnect(context),
			{
				defaultError: {
					type: "basic",
					name: copy("server:core.connection.error.name"),
					message: copy("server:core.connection.retryable"),
				},
			},
		);
		if (result.error) throw new LucidError(result.error);

		c.header("Cache-Control", "private, no-store");
		c.header("Pragma", "no-cache");
		c.status(204);
		return c.body(null);
	},
);

export default disconnectController;
