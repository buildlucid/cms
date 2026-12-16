import { createFactory } from "hono/factory";
import { controllerSchemas } from "../../../../schemas/account.js";
import { accountServices } from "../../../../services/index.js";
import type { LucidHonoContext } from "../../../../types/hono.js";
import { LucidError } from "../../../../utils/errors/index.js";
import handleServiceResult from "../../../../utils/services/handle-service-result.js";
import { copy } from "../../../i18n/index.js";
import authenticate from "../../middleware/authenticate.js";
import openApi from "../../openapi/index.js";
import formatApiResponse from "../../utils/build-response.js";
import createServiceContext from "../../utils/create-service-context.js";

const factory = createFactory();

const getMeController = factory.createHandlers(
	openApi.describeRoute(() => ({
		description: "Returns the authenticated user based on the access token.",
		tags: ["account"],
		summary: "Get Authenticated User",
		responses: openApi.responses({
			dataSchema: controllerSchemas.getMe.response,
		}),
	})),
	authenticate({ allowPasswordChange: true }),
	async (c: LucidHonoContext) => {
		const context = createServiceContext(c);

		const user = await handleServiceResult(
			accountServices.getAuthenticatedUser(context, {
				userId: c.get("auth").id,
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

export default getMeController;
