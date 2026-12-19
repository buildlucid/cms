import { createFactory } from "hono/factory";
import constants from "../../../../../constants/constants.js";
import { controllerSchemas } from "../../../../../schemas/auth.js";
import {
	authServices,
	userLoginServices,
} from "../../../../../services/index.js";
import { LucidError } from "../../../../../utils/errors/index.js";
import handleServiceResult from "../../../../../utils/services/handle-service-result.js";
import { copy } from "../../../../i18n/index.js";
import rateLimiter from "../../../middleware/rate-limiter.js";
import validateCsrf from "../../../middleware/validate-csrf.js";
import validate from "../../../middleware/validate.js";
import openApi from "../../../openapi/index.js";
import createServiceContext from "../../../utils/create-service-context.js";
import getClientAddress from "../../../utils/get-client-address.js";

const factory = createFactory();

const passkeyLoginController = factory.createHandlers(
	openApi.describeRoute(() => ({
		description:
			"Logs in with a passkey and sets a refresh and access token as httpOnly cookies. Passkeys check who's holding the device, so there's no two-factor step.",
		tags: ["auth"],
		summary: "Passkey Login",
		responses: openApi.responses(),
		parameters: openApi.parameters({
			headers: {
				csrf: true,
			},
		}),
		requestBody: openApi.requestBody(controllerSchemas.passkeyLogin.body),
	})),
	validateCsrf(),
	rateLimiter({
		mode: "ip",
		limit: constants.rateLimit.scopes.sensitive.limit,
		scope: constants.rateLimit.scopes.sensitive.scopeKey,
		windowMs: 60_000,
	}),
	validate("json", controllerSchemas.passkeyLogin.body),
	async (c) => {
		const body = c.req.valid("json");
		const context = createServiceContext(c);

		const userRes = await handleServiceResult(
			authServices.passkeys.login(context, {
				response: body,
			}),
			{
				defaultError: {
					type: "basic",
					code: "login",
					name: copy("server:core.routes.login.error.name"),
					message: copy("server:core.routes.login.error.message"),
				},
			},
		);
		if (userRes.error) throw new LucidError(userRes.error);

		// oxlint-disable-next-line lucid/comments -- skipping the challenge is deliberate: passkeys are already two factors
		// a passkey with user verification is already two factors, like a provider's own checks, so there's no challenge step
		const [refreshRes, accessRes] = await Promise.all([
			authServices.refreshToken.generateToken(c, userRes.data.id),
			authServices.accessToken.generateToken(c, userRes.data.id),
		]);
		if (refreshRes.error) throw new LucidError(refreshRes.error);
		if (accessRes.error) throw new LucidError(accessRes.error);

		const userAgent = c.req.header("user-agent") || null;

		const userLoginTrackRes = await handleServiceResult(
			userLoginServices.createSingle(context, {
				userId: userRes.data.id,
				tokenId: refreshRes.data.tokenId,
				authMethod: constants.passkeys.authMethod,
				ipAddress: getClientAddress(c),
				userAgent: userAgent,
			}),
			{
				defaultError: {
					type: "basic",
					name: copy("server:core.routes.login.error.name"),
					message: copy("server:core.routes.login.error.message"),
				},
			},
		);
		if (userLoginTrackRes.error) throw new LucidError(userLoginTrackRes.error);

		c.status(204);
		return c.body(null);
	},
);

export default passkeyLoginController;
