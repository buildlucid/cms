import type { HttpExtension, LucidHonoContext } from "@lucidcms/core/types";
import type { CloudflareExecutionContext } from "../types.js";
import isRecord from "../utils/is-record.js";

const getExecutionContext = (
	context: LucidHonoContext,
): CloudflareExecutionContext | null => {
	try {
		return context.executionCtx;
	} catch {
		return null;
	}
};

/** Exposes the Worker request's `cf` properties and execution context to Lucid. */
const platformContextExtension: HttpExtension = {
	key: "runtime-cloudflare:platform-context",
	phase: "beforeMiddleware",
	register: (app) => {
		app.use("*", async (context, next) => {
			context.set(
				"cf",
				(context.req.raw as Request & { cf?: unknown }).cf ?? null,
			);

			const executionContext = getExecutionContext(context);
			const props = executionContext?.props;
			if (isRecord(props) && typeof props.generation === "string") {
				context.set("cacheGeneration", props.generation);
			}

			context.set(
				"ctx",
				executionContext
					? {
							waitUntil: executionContext.waitUntil.bind(executionContext),
							...(executionContext.passThroughOnException
								? {
										passThroughOnException:
											executionContext.passThroughOnException.bind(
												executionContext,
											),
									}
								: {}),
						}
					: null,
			);
			await next();
		});
	},
};

export default platformContextExtension;
