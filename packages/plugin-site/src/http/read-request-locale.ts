import type { LucidHonoContext } from "@lucidcms/core/types";
import { getCookie } from "hono/cookie";
import type { Site } from "../site/create-site-loader.js";

/** Records which request data chose the locale. Only a path-based choice is safe across hosts. */
const readRequestLocale = (
	hono: LucidHonoContext,
	site: Site,
	path: string,
) => {
	const request = { usedUrl: false };
	const url = new URL(hono.req.url);
	const vary = new Set<string>();
	const locale = site.config.resolveLocale({
		path,
		get url() {
			request.usedUrl = true;
			return url;
		},
		header: (name) => {
			vary.add(name);
			return hono.req.header(name) ?? null;
		},
		cookie: (name) => {
			vary.add("Cookie");
			return getCookie(hono, name);
		},
	});
	return {
		locale,
		vary: [...vary],
		localeByPath: !request.usedUrl && vary.size === 0,
	};
};

export default readRequestLocale;
