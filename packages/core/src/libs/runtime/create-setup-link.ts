import constants from "../../constants/constants.js";
import createLink from "../../services/auth/setup/create-link.js";
import { LucidError } from "../../utils/errors/index.js";
import type { LucidHost } from "./create-lucid-host.js";

/**
 * Creates a setup link for the first account through its own invocation of `host`, for runtimes
 * to print when they start, with the hours until it expires. Keeps a token that hasn't expired,
 * resolving to `kept`, so a restart, or another instance starting at the same time, doesn't break a
 * link someone may be using. Print a link to the console only, never to structured logs, as whoever
 * opens it becomes the super admin.
 */
const createSetupLink = async (
	host: LucidHost,
	options?: Parameters<LucidHost["createInvocation"]>[0],
) => {
	const invocation = host.createInvocation(options);

	try {
		const context = await invocation.getServiceContext();
		const result = await createLink(context, { keepUnexpired: true });
		if (result.error) throw new LucidError(result.error);
		if (result.data.status !== "created") return result.data;

		return {
			...result.data,
			expiresInHours: constants.setupToken.expirationMinutes / 60,
		};
	} finally {
		await invocation.destroy();
	}
};

export default createSetupLink;
