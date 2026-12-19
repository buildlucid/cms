import { withResponseCleanup } from "@lucidcms/core/runtime";
import { defineMiddleware } from "astro/middleware";
import protectResponse from "./protect-response.js";
import {
	destroyRequestInvocation,
	finishRequestInvocation,
	hasRequestInvocation,
} from "./request-invocation.js";

type CloudflareLocals = {
	cfContext?: { waitUntil(promise: Promise<unknown>): void };
};

/**
 * Cleans up the Lucid invocation when the response finishes, the client disconnects or handling
 * throws.
 */
export const onRequest = defineMiddleware(async (context, next) => {
	try {
		const response = protectResponse(context, await next());

		const contentType = response.headers.get("content-type") ?? "";
		const page =
			contentType.startsWith("text/html") &&
			!response.headers.has("content-encoding");
		if (!page && !hasRequestInvocation(context.locals)) return response;

		const { cfContext } = context.locals as CloudflareLocals;
		return await withResponseCleanup(
			response,
			// oxlint-disable-next-line lucid/comments -- error page can replace the response and share locals
			// A response without a body may still be replaced by Astro's error page, which shares the locals.
			() =>
				response.body
					? finishRequestInvocation(context.locals)
					: destroyRequestInvocation(context.locals),
			{
				signal: context.request.signal,
				waitUntil: cfContext && ((promise) => cfContext.waitUntil(promise)),
			},
		);
	} catch (error) {
		if (context.cache.enabled) context.cache.set(false);
		// oxlint-disable-next-line lucid/comments -- Astro may still render an error page
		// Astro may still render an error page for this request, so the invocation isn't marked finished.
		await destroyRequestInvocation(context.locals);
		throw error;
	}
});
