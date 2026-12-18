import constants from "../../../constants/constants.js";
import cliLogger from "../logger.js";

/** Prints the link for creating the first account. It stays out of Lucid's logs, as whoever opens it becomes the super admin. */
const logSetupLink = (link: string, options?: { spaceAfter?: boolean }) => {
	cliLogger.info(
		`No account exists yet. Create the first one with this link, which expires in ${constants.setupToken.expirationMinutes / 60} hours:`,
		{ spaceBefore: true },
	);
	cliLogger.log(cliLogger.color.blue(link), {
		indent: 2,
		spaceAfter: options?.spaceAfter,
	});
};

export default logSetupLink;
