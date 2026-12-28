import { logger } from "@lucidcms/core/runtime";
import type { EnvironmentVariables } from "@lucidcms/core/types";
import { PLATFORM_BINDING } from "../constants.js";
import type { HostedPlatform } from "../types.js";
import isRecord from "./is-record.js";

const isPlatformService = (
	value: unknown,
): value is Pick<HostedPlatform, "isActive"> =>
	isRecord(value) && typeof value.isActive === "function";

/** Standalone Workers run as usual. A managed alarm waits for the platform to confirm the site is active. */
const canRunAlarm = async (env: EnvironmentVariables) => {
	if (!(PLATFORM_BINDING in env)) return true;

	try {
		const platform = env[PLATFORM_BINDING];
		if (!isPlatformService(platform)) {
			throw new Error(`Invalid "${PLATFORM_BINDING}" service binding.`);
		}
		return (await platform.isActive()) === true;
	} catch (error) {
		logger.error({
			message: "Couldn't check whether the site is active for an alarm",
			error,
		});
		return false;
	}
};

export default canRunAlarm;
