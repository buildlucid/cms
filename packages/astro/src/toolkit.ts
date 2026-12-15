import type { Toolkit } from "@lucidcms/core/types";
import lucid from "lucid:hosted";
import { getRequestToolkit } from "./internal/request-invocation.js";
import type { LucidAstroContext } from "./types.js";

/** Returns the Lucid toolkit for the current Astro request, in an Astro project using the Lucid integration. */
const getToolkit = (context: LucidAstroContext): Promise<Toolkit> =>
	getRequestToolkit(context, lucid);

export default getToolkit;
