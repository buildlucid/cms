import { createSetupLink, logger } from "@lucidcms/core/runtime";
import type { LucidHost } from "@lucidcms/core/types";

/** Prints a link to create the first account, on a primary deployment that has none. A failure is only logged, so the server keeps running. */
const printSetupLink = async (host: LucidHost) => {
	if (host.config.role === "content") return;

	try {
		const setup = await createSetupLink(host, { env: host.env });
		if (setup.status === "created") {
			console.log(
				`No account exists yet. Create the first one with this link, which expires in ${setup.expiresInHours} hours:\n${setup.link}`,
			);
		} else if (setup.status === "kept") {
			console.log(
				"No account exists yet. A setup link was already created. For a new one, run `lucidcms users:setup-link`.",
			);
		}
	} catch (error) {
		logger.warn({
			error,
			event: "runtime-node.setup-link.failed",
			message: "Couldn't create a setup link",
			scope: "runtime-node",
		});
	}
};

export default printSetupLink;
