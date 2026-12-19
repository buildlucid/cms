import type { APIRoute } from "astro";
import lucid from "lucid:hosted";

/** Serves Lucid's paths, which the integration routes here, with Lucid. */
export const ALL: APIRoute = ({ request, clientAddress, cache }) => {
	if (cache.enabled) cache.set(false);
	return lucid.handle(request, { clientAddress });
};
export const prerender = false;
