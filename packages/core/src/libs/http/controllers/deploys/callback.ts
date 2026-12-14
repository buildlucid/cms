import { createFactory } from "hono/factory";
import constants from "../../../../constants/constants.js";
import { controllerSchemas } from "../../../../schemas/deploys.js";
import { deployServices } from "../../../../services/index.js";
import { LucidError } from "../../../../utils/errors/index.js";
import handleServiceResult from "../../../../utils/services/handle-service-result.js";
import { copy } from "../../../i18n/index.js";
import rateLimiter from "../../middleware/rate-limiter.js";
import validate from "../../middleware/validate.js";
import openApi from "../../openapi/index.js";
import createServiceContext from "../../utils/create-service-context.js";

const factory = createFactory();

const callbackController = factory.createHandlers(
	openApi.describeRoute(() => ({
		description:
			"Takes a run's status from its CI. The URL is signed for one run and handed to the provider as `callbackUrl`.",
		tags: ["deploys"],
		summary: "Report Deploy Run Status",
		responses: openApi.responses(),
		parameters: openApi.parameters({
			params: controllerSchemas.callback.params,
			query: controllerSchemas.callback.query.string,
		}),
		requestBody: openApi.requestBody(controllerSchemas.callback.body),
	})),
	rateLimiter({
		mode: "ip",
		limit: constants.rateLimit.scopes.standard.limit,
		scope: constants.rateLimit.scopes.standard.scopeKey,
		windowMs: 60_000,
	}),
	validate("param", controllerSchemas.callback.params),
	validate("query", controllerSchemas.callback.query.string),
	validate("json", controllerSchemas.callback.body),
	async (c) => {
		const { id } = c.req.valid("param");
		const { token } = c.req.valid("query");
		const body = c.req.valid("json");
		const context = createServiceContext(c);

		const result = await handleServiceResult(
			deployServices.callback(context, {
				id: Number.parseInt(id, 10),
				token,
				update: body,
			}),
			{
				defaultError: {
					type: "basic",
					message: copy("server:core.deploys.callback.failed"),
				},
			},
		);
		if (result.error) throw new LucidError(result.error);

		c.status(204);
		return c.body(null);
	},
);

export default callbackController;
