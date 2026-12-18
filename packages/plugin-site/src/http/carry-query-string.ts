import { previewParams } from "@lucidcms/client/contract";
import readPageQuery from "./read-page-query.js";

const previewNames: string[] = Object.values(previewParams);

const isSameOrigin = (location: string, requestUrl: URL) => {
	try {
		return new URL(location, requestUrl).origin === requestUrl.origin;
	} catch {
		return false;
	}
};

/**
 * Adds a request's query string to a redirect location, before any fragment so it reaches the
 * destination. A location with its own query string keeps it instead. Lucid's preview parameters
 * follow their own rule: a redirect on the same site always keeps them, merged into the location's
 * own query string, so the preview goes on, and a redirect to another site never gets them.
 */
const carryQueryString = (location: string, requestUrl: URL) => {
	const hashIndex = location.indexOf("#");
	const base = hashIndex === -1 ? location : location.slice(0, hashIndex);
	const hash = hashIndex === -1 ? "" : location.slice(hashIndex);
	const sameOrigin = isSameOrigin(location, requestUrl);
	const queryIndex = base.indexOf("?");

	if (queryIndex === -1) {
		if (sameOrigin) return `${base}${requestUrl.search}${hash}`;

		const query = readPageQuery(requestUrl.search);
		return query.size > 0 ? `${base}?${query}${hash}` : location;
	}

	const preview = [...requestUrl.searchParams].filter(([name]) =>
		previewNames.includes(name),
	);
	if (!sameOrigin || preview.length === 0) return location;

	const query = readPageQuery(base.slice(queryIndex + 1));
	for (const [name, value] of preview) query.append(name, value);
	return `${base.slice(0, queryIndex)}?${query}${hash}`;
};

export default carryQueryString;
