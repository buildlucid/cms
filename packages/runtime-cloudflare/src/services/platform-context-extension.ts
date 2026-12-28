import type { HttpExtension, LucidHonoContext } from "@lucidcms/core/types";
import { CONTENT_CHANGE_HEADER } from "../constants.js";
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
				const change = context.req.header(CONTENT_CHANGE_HEADER);
				context.set("contentGeneration", props.generation);
				context.set(
					"contentChange",
					change ? `${props.generation}:${change}` : props.generation,
				);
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
