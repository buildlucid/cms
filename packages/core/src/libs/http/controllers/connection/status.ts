import { createFactory } from "hono/factory";
import { controllerSchemas } from "../../../../schemas/connection.js";
import { connectionServices } from "../../../../services/index.js";
import { LucidError } from "../../../../utils/errors/index.js";
import handleServiceResult from "../../../../utils/services/handle-service-result.js";
import { copy } from "../../../i18n/index.js";
import authenticate from "../../middleware/authenticate.js";
import openApi from "../../openapi/index.js";
import formatApiResponse from "../../utils/build-response.js";
import createServiceContext from "../../utils/create-service-context.js";

const factory = createFactory();

const statusController = factory.createHandlers(
	openApi.describeRoute(() => ({
		description: "Returns the Lucid connection and revalidates stale state.",
		tags: ["connection"],
		summary: "Get Lucid Connection",
		responses: openApi.responses({
			dataSchema: controllerSchemas.status.response,
		}),
	})),
	authenticate(),
	async (c) => {
		const context = createServiceContext(c);
		const result = await handleServiceResult(
			connectionServices.status(context),
			{
				defaultError: {
					type: "basic",
					name: copy("server:core.connection.error.name"),
					message: copy("server:core.connection.failed"),
				},
			},
		);
		if (result.error) throw new LucidError(result.error);

		c.header("Cache-Control", "private, no-store");
		c.header("Pragma", "no-cache");
		c.status(200);
		return c.json(formatApiResponse(c, { data: result.data }));
	},
);

export default statusController;
