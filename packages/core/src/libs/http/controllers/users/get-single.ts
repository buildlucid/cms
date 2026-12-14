import { createFactory } from "hono/factory";
import { controllerSchemas } from "../../../../schemas/users.js";
import { userServices } from "../../../../services/index.js";
import { LucidError } from "../../../../utils/errors/index.js";
import handleServiceResult from "../../../../utils/services/handle-service-result.js";
import { copy } from "../../../i18n/index.js";
import authenticate from "../../middleware/authenticate.js";
import validate from "../../middleware/validate.js";
import openApi from "../../openapi/index.js";
import formatApiResponse from "../../utils/build-response.js";
import createServiceContext from "../../utils/create-service-context.js";

const factory = createFactory();

const getSingleController = factory.createHandlers(
	openApi.describeRoute(() => ({
		description: "Returns a single user by ID.",
		tags: ["users"],
		summary: "Get User",
		responses: openApi.responses({
			dataSchema: controllerSchemas.getSingle.response,
		}),
		parameters: openApi.parameters({
			params: controllerSchemas.getSingle.params,
		}),
	})),
	authenticate(),
	validate("param", controllerSchemas.getSingle.params),
	async (c) => {
		const { id } = c.req.valid("param");
		const context = createServiceContext(c);

		const user = await handleServiceResult(
			userServices.getSingle(context, {
				userId: Number.parseInt(id, 10),
				authUser: c.get("auth"),
			}),
			{
				defaultError: {
					type: "basic",
					name: copy("server:core.routes.user.fetch.error.name"),
					message: copy("server:core.routes.user.fetch.error.message"),
				},
			},
		);
		if (user.error) throw new LucidError(user.error);

		c.status(200);
		return c.json(
			formatApiResponse(c, {
				data: user.data,
			}),
		);
	},
);

export default getSingleController;
