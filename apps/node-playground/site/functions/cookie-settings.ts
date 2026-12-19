import type { CookieSettings } from "@lucidcms/cookies";
import { LucidError } from "@lucidcms/core";
import { defineSiteFunction } from "@lucidcms/site";

/** Reads the cookies plugin's settings in the page's locale, for `components/cookie-banner`. Null in previews and until editors save the settings. */
const cookieSettings = defineSiteFunction(
	async ({
		toolkit,
		locale,
		version,
		preview,
	}): Promise<CookieSettings | null> => {
		if (preview !== null || !toolkit.cookies) return null;

		const read = await toolkit.cookies.getSettings({
			locale,
			version: version("cookie-settings") ?? undefined,
		});
		if (read.error) throw new LucidError(read.error);
		return read.data;
	},
);

export default cookieSettings;
