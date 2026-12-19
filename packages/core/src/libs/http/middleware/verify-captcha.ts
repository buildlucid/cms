import type { CaptchaForm } from "@lucidcms/types";
import { createMiddleware } from "hono/factory";
import constants from "../../../constants/constants.js";
import { captchaServices } from "../../../services/index.js";
import type { LucidAuth, LucidHonoContext } from "../../../types/hono.js";
import { LucidError } from "../../../utils/errors/index.js";
import handleServiceResult from "../../../utils/services/handle-service-result.js";
import getCaptchaForms from "../../captcha/get-forms.js";
import createServiceContext from "../utils/create-service-context.js";

/** Checks the captcha token header for protected forms. Use after rate limiting and before validation. Signed-in requests skip it. */
const verifyCaptcha = (form: CaptchaForm) =>
	createMiddleware(async (c: LucidHonoContext, next) => {
		const policy = getCaptchaForms(c.get("config").captcha)[form];
		const auth = c.get("auth") as LucidAuth | undefined;
		if (!policy.enabled || auth) return await next();

		const verifyRes = await handleServiceResult(
			captchaServices.verify(createServiceContext(c), {
				token: c.req.header(constants.headers.captcha),
				action: policy.action,
			}),
		);
		if (verifyRes.error) throw new LucidError(verifyRes.error);

		return await next();
	});

export default verifyCaptcha;
