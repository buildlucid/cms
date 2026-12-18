import type { ResolvedLucidConfig } from "../../../types/config.js";
import type { CdnAdapterInstance } from "../../cdn/types.js";
import addContentSecurityPolicySources from "./add-content-security-policy-sources.js";

/**
 * Adds the CDN origin to CSP and leaves CORP and Referrer-Policy to `defaultSecurityHeaders`, so
 * routes can set their own.
 */
const getSecurityHeaders = (
	configured: ResolvedLucidConfig["http"]["security"]["headers"],
	cdn: CdnAdapterInstance | null,
) => {
	const headers = {
		...configured,
		crossOriginResourcePolicy: false,
		referrerPolicy: false,
	};
	if (!cdn || !headers.contentSecurityPolicy) return headers;

	headers.contentSecurityPolicy = { ...headers.contentSecurityPolicy };
	addContentSecurityPolicySources(
		{ http: { security: { headers } } },
		{ connectSrc: [cdn.url], imgSrc: [cdn.url], mediaSrc: [cdn.url] },
	);
	return headers;
};

export default getSecurityHeaders;
