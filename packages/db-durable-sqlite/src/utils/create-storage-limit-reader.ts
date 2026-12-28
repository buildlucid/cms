import type { HostedPlatform } from "@lucidcms/cloudflare/types";
import type { EnvironmentVariables } from "@lucidcms/core/types";
import { MAX_DATABASE_BYTES, PLATFORM_BINDING } from "../constants.js";

const isPlatformBinding = (
	value: unknown,
): value is Pick<HostedPlatform, "databaseLimitBytes"> =>
	value !== null &&
	(typeof value === "object" || typeof value === "function") &&
	"databaseLimitBytes" in value &&
	typeof value.databaseLimitBytes === "function";

const parseDatabaseLimit = (value: unknown) => {
	if (typeof value !== "number" || !Number.isSafeInteger(value) || value <= 0) {
		throw new RangeError(
			"The database limit must be a positive number of bytes.",
		);
	}
	return Math.min(value, MAX_DATABASE_BYTES);
};

/** Validates the configured limit once and reads the current hosting limit on each request. */
const createStorageLimitReader = (
	env: EnvironmentVariables,
	maxDatabaseBytes = MAX_DATABASE_BYTES,
) => {
	const configuredLimit = parseDatabaseLimit(maxDatabaseBytes);
	const platform = env[PLATFORM_BINDING];
	return async () => {
		if (platform === undefined) return configuredLimit;
		if (!isPlatformBinding(platform)) {
			throw new Error("Invalid Lucid Platform database binding.");
		}
		return Math.min(
			configuredLimit,
			parseDatabaseLimit(await platform.databaseLimitBytes()),
		);
	};
};

export default createStorageLimitReader;
