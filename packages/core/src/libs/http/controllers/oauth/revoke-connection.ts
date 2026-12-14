import { createFactory } from "hono/factory";
import { oauthSchemas } from "../../../../schemas/oauth.js";
import { oauthServices, userServices } from "../../../../services/index.js";
import { LucidError } from "../../../../utils/errors/index.js";
import handleServiceResult from "../../../../utils/services/handle-service-result.js";
import { Permissions } from "../../../permission/definitions.js";
import { canManageOAuthConnection } from "../../../permission/oauth-connections.js";
import authenticate from "../../middleware/authenticate.js";
import validateCsrf from "../../middleware/validate-csrf.js";
import validate from "../../middleware/validate.js";
import openApi from "../../openapi/index.js";
import createServiceContext from "../../utils/create-service-context.js";

const factory = createFactory();

const revokeConnectionController = factory.createHandlers(
	openApi.describeRoute(() => ({
		description: "Revokes an OAuth connection and its active tokens.",
		tags: ["oauth-connections"],
		summary: "Revoke OAuth Connection",
		responses: openApi.responses(),
		parameters: openApi.parameters({
			headers: { csrf: true },
			params: oauthSchemas.connection.params,
		}),
	})),
	validateCsrf(),
	authenticate(),
	validate("param", oauthSchemas.connection.params),
	async (c) => {
		const { id, userId } = c.req.valid("param");
		const context = createServiceContext(c);
		const current = await handleServiceResult(
			oauthServices.getConnection(context, { id }),
			{ defaultError: { type: "basic" } },
		);
		if (current.error) throw new LucidError(current.error);
		if (
			userId !== undefined &&
			(current.data.principalType !== "user" || current.data.userId !== userId)
		) {
			throw new LucidError({ type: "basic", status: 404 });
		}

		if (
			!canManageOAuthConnection({
				connection: current.data,
				auth: c.get("auth"),
				systemPermission: Permissions.IntegrationsDelete,
			})
		) {
			throw new LucidError({ type: "authorization", status: 403 });
		}
		if (current.data.principalType === "user" && current.data.userId !== null) {
			const userAccessRes = await userServices.checks.checkUserAccess(context, {
				auth: c.get("auth"),
				id: current.data.userId,
			});
			if (userAccessRes.error) throw new LucidError(userAccessRes.error);
		}

		const result = await handleServiceResult(
			oauthServices.revokeConnection(context, { id }),
			{ defaultError: { type: "basic" } },
		);
		if (result.error) throw new LucidError(result.error);

		return c.body(null, 204);
	},
);

export default revokeConnectionController;
