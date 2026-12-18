import { createMiddleware } from "hono/factory";
import type { ResolvedLucidConfig } from "../../../types/config.js";

/** A configured header's value: `true` asks for the standard one, `false` leaves it out. */
const headerValue = (
	configured: boolean | string | undefined,
	standard: string,
) => (configured === true ? standard : configured || null);

/**
 * Sets the configured CORP and Referrer-Policy headers after the route, unless it set its own, such
 * as public media that every origin may load or a preview that sends no referrer. `secureHeaders`
 * leaves both to this middleware, as it would replace the route's values.
 */
const defaultSecurityHeaders = (
	configured: ResolvedLucidConfig["http"]["security"]["headers"],
) => {
	const defaults = [
		[
			"Cross-Origin-Resource-Policy",
			headerValue(configured?.crossOriginResourcePolicy, "same-origin"),
		],
		["Referrer-Policy", headerValue(configured?.referrerPolicy, "no-referrer")],
	] as const;

	return createMiddleware(async (c, next) => {
		await next();
		for (const [name, value] of defaults) {
			if (value && !c.res.headers.has(name)) c.header(name, value);
		}
	});
};

export default defaultSecurityHeaders;
