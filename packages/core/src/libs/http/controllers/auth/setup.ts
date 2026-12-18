import { createFactory } from "hono/factory";
import constants from "../../../../constants/constants.js";
import { controllerSchemas } from "../../../../schemas/auth.js";
import { userServices } from "../../../../services/index.js";
import { LucidError } from "../../../../utils/errors/index.js";
import handleServiceResult from "../../../../utils/services/handle-service-result.js";
import { copy } from "../../../i18n/index.js";
import rateLimiter from "../../middleware/rate-limiter.js";
import validateCsrf from "../../middleware/validate-csrf.js";
import validate from "../../middleware/validate.js";
import verifyCaptcha from "../../middleware/verify-captcha.js";
import openApi from "../../openapi/index.js";
import createServiceContext from "../../utils/create-service-context.js";

const factory = createFactory();

const setupController = factory.createHandlers(
	openApi.describeRoute(() => ({
		description:
			"Creates the initial admin user. This endpoint can only be used when no users exist in the system, and needs the token from a setup link. The server prints a setup link when it starts while no users exist, unless an earlier link is still valid, and `lucidcms users:setup-link` prints a new one, which replaces the last. Links expire after 24 hours. Even if password auth is disabled, you will still be required to set one here.",
		tags: ["auth"],
		summary: "Initial Admin Setup",
		responses: openApi.responses(),
		parameters: openApi.parameters({
			headers: {
				csrf: true,
				captcha: false,
			},
		}),
		requestBody: openApi.requestBody(controllerSchemas.setup.body),
	})),
	validateCsrf(),
	rateLimiter({
		mode: "ip",
		limit: constants.rateLimit.scopes.sensitive.limit,
		scope: constants.rateLimit.scopes.sensitive.scopeKey,
		windowMs: 60_000,
	}),
	verifyCaptcha("setup"),
	validate("json", controllerSchemas.setup.body),
	async (c) => {
		const { email, username, firstName, lastName, password, token } =
			c.req.valid("json");
		const context = createServiceContext(c);

		const createAdminRes = await handleServiceResult(
			userServices.createInitialAdmin(context, {
				email,
				username,
				firstName,
				lastName,
				password,
				token,
			}),
			{
				defaultError: {
					type: "basic",
					name: copy("server:core.routes.user.create.error.name"),
					message: copy("server:core.routes.user.create.error.message"),
				},
			},
		);
		if (createAdminRes.error) throw new LucidError(createAdminRes.error);

		c.status(204);
		return c.body(null);
	},
);

export default setupController;
