import { createFactory } from "hono/factory";
import { accountServices } from "../../../../services/index.js";
import { LucidError } from "../../../../utils/errors/index.js";
import handleServiceResult from "../../../../utils/services/handle-service-result.js";
import { copy } from "../../../i18n/index.js";
import authenticate from "../../middleware/authenticate.js";
import validateCsrf from "../../middleware/validate-csrf.js";
import openApi from "../../openapi/index.js";
import createServiceContext from "../../utils/create-service-context.js";

const factory = createFactory();

const cancelEmailChangeController = factory.createHandlers(
	openApi.describeRoute(() => ({
		description: "Cancels the authenticated user's pending email change.",
		tags: ["account"],
		summary: "Cancel Pending Email Change",
		responses: openApi.responses(),
		parameters: openApi.parameters({
			headers: {
				csrf: true,
			},
		}),
	})),
	validateCsrf(),
	authenticate(),
	async (c) => {
		const context = createServiceContext(c);

		const cancelEmailChange = await handleServiceResult(
			accountServices.cancelEmailChange(context, {
				userId: c.get("auth").id,
			}),
			{
				defaultError: {
					type: "basic",
					name: copy("server:core.routes.cancel.email.change.error.name"),
					message: copy("server:core.routes.cancel.email.change.error.message"),
				},
			},
		);

		if (cancelEmailChange.error) throw new LucidError(cancelEmailChange.error);

		c.status(204);
		return c.body(null);
	},
);

export default cancelEmailChangeController;
