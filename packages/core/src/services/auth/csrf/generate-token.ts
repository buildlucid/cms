import crypto from "node:crypto";
import { getCookie, setCookie } from "hono/cookie";
import constants from "../../../constants/constants.js";
import type { LucidHonoContext } from "../../../types/hono.js";
import { isRequestSecure } from "../../../utils/helpers/index.js";
import type { ServiceResponse } from "../../../utils/services/types.js";

const TOKEN_FORMAT = /^[0-9a-f]{64}$/;

/** Keeps the browser's current token, so a tab asking for one doesn't invalidate the others'. */
const generateToken = async (c: LucidHonoContext): ServiceResponse<string> => {
	const current = getCookie(c, constants.cookies.csrf);
	const token =
		current && TOKEN_FORMAT.test(current)
			? current
			: crypto.randomBytes(32).toString("hex");

	setCookie(c, constants.cookies.csrf, token, {
		maxAge: constants.csrfExpiration,
		httpOnly: true,
		secure: isRequestSecure(c),
		sameSite: "strict",
		path: "/",
	});

	return {
		error: undefined,
		data: token,
	};
};

export default generateToken;
