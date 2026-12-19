import { getUrlHosts } from "@lucidcms/core/extension";
import type { SiteUrls } from "./resolve-site-urls.js";

/**
 * Returns the configured site origin a request to the CMS's root files is for, matched by host.
 * Unknown hosts get the default locale's origin, so only configured values are ever used.
 */
const matchRequestOrigin = (siteUrls: SiteUrls, requestUrl: string) => {
	const { host } = new URL(requestUrl);
	return (
		[...siteUrls.origins].find((origin) =>
			getUrlHosts(origin).includes(host),
		) ?? siteUrls.url.origin
	);
};

export default matchRequestOrigin;
