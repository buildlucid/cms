import { setCookie } from "hono/cookie";
import { createFactory } from "hono/factory";
import constants from "../../../../../constants/constants.js";
import buildCallbackRedirectUrl from "../../../../../libs/auth-providers/helpers/build-callback-redirect-url.js";
import { controllerSchemas } from "../../../../../schemas/auth.js";
import {
	getAuthProviderFlowCookieName,
	getAuthProviderFlowCookieOptions,
} from "../../../../../services/auth/providers/helpers/flow-security.js";
import { authServices } from "../../../../../services/index.js";
import type { LucidAuth } from "../../../../../types/hono.js";
import { LucidError } from "../../../../../utils/errors/index.js";
import { getBaseUrl } from "../../../../../utils/helpers/index.js";
import handleServiceResult from "../../../../../utils/services/handle-service-result.js";
import { copy } from "../../../../i18n/index.js";
import rateLimiter from "../../../middleware/rate-limiter.js";
import softAuthenticate from "../../../middleware/soft-authenticate.js";
import validateCsrf from "../../../middleware/validate-csrf.js";
import validate from "../../../middleware/validate.js";
import openApi from "../../../openapi/index.js";
import formatApiResponse from "../../../utils/build-response.js";
import createServiceContext from "../../../utils/create-service-context.js";

const factory = createFactory();

const providerInitiateController = factory.createHandlers(
	openApi.describeRoute(() => ({
		description:
			"Starts logging in, or linking an account, with an auth provider. Returns the provider's login page to send the user to.",
		tags: ["auth"],
		summary: "Initiate Provider Authentication",
		responses: openApi.responses({
			dataSchema: controllerSchemas.providerInitiate.response,
		}),
		parameters: openApi.parameters({
			params: controllerSchemas.providerInitiate.params,
			headers: {
				csrf: true,
			},
		}),
		requestBody: openApi.requestBody(controllerSchemas.providerInitiate.body),
	})),
	validateCsrf(),
	softAuthenticate,
	rateLimiter({
		mode: "ip",
		limit: constants.rateLimit.scopes.sensitive.limit,
		scope: constants.rateLimit.scopes.sensitive.scopeKey,
		windowMs: 60_000,
	}),
	validate("param", controllerSchemas.providerInitiate.params),
	validate("json", controllerSchemas.providerInitiate.body),
	async (c) => {
		const { providerKey } = c.req.valid("param");
		const { invitationToken, redirectPath, actionType } = c.req.valid("json");
		const auth = c.get("auth") as LucidAuth | undefined;
		const context = createServiceContext(c);

		// oxlint-disable-next-line lucid/comments -- security: linked providers skip two-factor
		// A linked provider logs in without two-factor authentication, so linking one needs a recent login.
		if (actionType === constants.authState.actionTypes.authLink && auth) {
			const recentRes = authServices.checks.checkRecentAuthentication(auth);
			if (recentRes.error) throw new LucidError(recentRes.error);
		}

		const initiateAuthRes = await handleServiceResult(
			authServices.providers.initiate(context, {
				providerKey,
				invitationToken,
				redirectPath,
				actionType,
				authenticatedUserId: auth?.id,
			}),
			{
				defaultError: {
					type: "basic",
					name: copy("server:core.routes.initiate.auth.error.name"),
					message: copy("server:core.routes.initiate.auth.error.message"),
				},
			},
		);
		if (initiateAuthRes.error) throw new LucidError(initiateAuthRes.error);

		const state = new URL(initiateAuthRes.data.redirectUrl).searchParams.get(
			"state",
		);
		if (!state) {
			throw new LucidError({
				type: "basic",
				status: 500,
				message: copy("server:core.routes.initiate.auth.error.message"),
			});
		}

		const callbackUrl = buildCallbackRedirectUrl(
			getBaseUrl(context),
			providerKey,
		);
		setCookie(
			c,
			getAuthProviderFlowCookieName(context, state),
			state,
			getAuthProviderFlowCookieOptions(callbackUrl),
		);

		c.header("Cache-Control", "private, no-store");
		c.header("Pragma", "no-cache");
		c.status(200);
		return c.json(
			formatApiResponse(c, {
				data: initiateAuthRes.data,
			}),
		);
	},
);

export default providerInitiateController;
