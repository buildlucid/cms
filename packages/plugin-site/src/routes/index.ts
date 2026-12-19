import { defineRoute, middleware, openApi } from "@lucidcms/core";
import { CLEAR_CACHE_ROUTE } from "../constants.js";
import clearCache from "../tasks/clear-cache.js";

/** Admin maintenance routes, for the Operations page tile. */
const routes = () => [
	defineRoute({
		method: "post",
		path: CLEAR_CACHE_ROUTE,
		middleware: [
			middleware.validateCsrf(),
			middleware.authenticate(),
			middleware.permissions(["settings:update"]),
		],
		docs: {
			description:
				"Clear stored ISR pages and fragments and request a purge of shared pages in Workers Cache.",
			tags: ["site-plugin"],
			summary: "Clear Stored Pages",
			responses: openApi.responses(),
			parameters: openApi.parameters({ headers: { csrf: true } }),
		},
		handler: async ({ hono, context, toolkit }) => {
			await clearCache.run({ context, toolkit, input: {} });

			hono.status(204);
			return hono.body(null);
		},
	}),
];

export default routes;
