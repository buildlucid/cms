import { createFactory } from "hono/factory";
import { controllerSchemas } from "../../../../schemas/account.js";
import { accountServices } from "../../../../services/index.js";
import { LucidError } from "../../../../utils/errors/index.js";
import handleServiceResult from "../../../../utils/services/handle-service-result.js";
import { copy } from "../../../i18n/index.js";
import validate from "../../middleware/validate.js";
import openApi from "../../openapi/index.js";
import createServiceContext from "../../utils/create-service-context.js";

const factory = createFactory();

const verifyEmailChangeRevertController = factory.createHandlers(
	openApi.describeRoute(() => ({
		description: "Verifies an email change cancel/revert token is valid.",
		tags: ["account"],
		summary: "Verify Email Change Revert Token",
		responses: openApi.responses(),
		parameters: openApi.parameters({
			params: controllerSchemas.verifyEmailChangeRevert.params,
		}),
	})),
	validate("param", controllerSchemas.verifyEmailChangeRevert.params),
	async (c) => {
		const { token } = c.req.valid("param");
		const context = createServiceContext(c);

		const tokenResult = await handleServiceResult(
			accountServices.verifyEmailChangeRevert(context, {
				token,
			}),
			{
				defaultError: {
					type: "basic",
					name: copy(
						"server:core.routes.verify.email.change.revert.error.message",
					),
					message: copy(
						"server:core.routes.verify.email.change.revert.error.message",
					),
				},
			},
		);

		if (tokenResult.error) throw new LucidError(tokenResult.error);

		c.status(204);
		return c.body(null);
	},
);

export default verifyEmailChangeRevertController;
