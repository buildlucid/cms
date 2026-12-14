import { createFactory } from "hono/factory";
import { controllerSchemas } from "../../../../../schemas/account.js";
import { accountServices } from "../../../../../services/index.js";
import { LucidError } from "../../../../../utils/errors/index.js";
import handleServiceResult from "../../../../../utils/services/handle-service-result.js";
import { copy } from "../../../../i18n/index.js";
import { ExternalScopes } from "../../../../permission/external-scopes.js";
import externalAuthentication from "../../../middleware/external-authenticate.js";
import externalScopes from "../../../middleware/external-scopes.js";
import openApi from "../../../openapi/index.js";
import formatApiResponse from "../../../utils/build-response.js";
import createServiceContext from "../../../utils/create-service-context.js";

const factory = createFactory();

const getController = factory.createHandlers(
	openApi.describeRoute(() => ({
		description:
			"Returns the account associated with an external user credential.",
		tags: ["content-account"],
		summary: "Get Account",
		responses: openApi.responses({
			dataSchema: controllerSchemas.content.get.response,
		}),
		security: openApi.security(),
	})),
	externalAuthentication({ principalType: "user" }),
	externalScopes([ExternalScopes.AccountRead]),
	async (c) => {
		const context = createServiceContext(c);
		const accountRes = await handleServiceResult(
			accountServices.content.get(context, {
				userId: c.get("externalUserId"),
			}),
			{
				defaultError: {
					type: "basic",
					name: copy("server:core.routes.user.fetch.error.name"),
					message: copy("server:core.routes.user.fetch.error.message"),
				},
			},
		);
		if (accountRes.error) throw new LucidError(accountRes.error);

		c.header("Cache-Control", "private, no-store");
		c.header("Pragma", "no-cache");
		c.status(200);
		return c.json(
			formatApiResponse(c, {
				data: accountRes.data,
			}),
		);
	},
);

export default getController;
