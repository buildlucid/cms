import type { ServiceContext } from "./types.js";

/** Finishes work after the response when the runtime can, and otherwise waits for it. A failure is only logged once the response has gone, so the response can't depend on the work. */
const finishLater = async (
	context: Pick<ServiceContext, "waitUntil">,
	work: Promise<unknown>,
) => {
	if (context.waitUntil) context.waitUntil(work);
	else await work;
};

export default finishLater;
