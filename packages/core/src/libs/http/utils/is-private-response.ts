/**
 * Whether a response's headers keep it out of shared caches: it sets a cookie, or `Cache-Control`
 * or a CDN's own version of it, such as `CDN-Cache-Control`, says `private` or `no-store`.
 */
const isPrivateResponse = (headers: Headers) =>
	headers.has("Set-Cookie") ||
	[...headers].some(
		([name, value]) =>
			name.endsWith("cache-control") && /\b(?:private|no-store)\b/i.test(value),
	);

export default isPrivateResponse;
