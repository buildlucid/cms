import { logger } from "@lucidcms/core";
import type { ServiceContext } from "@lucidcms/core/types";
import { PLUGIN_KEY } from "../constants.js";
import type { KvBinding } from "../types.js";

const RATE_LIMIT_ERROR = "429 Too Many Requests";
const MAX_ATTEMPTS = 4;
const RETRY_DELAY_MS = 1000;

const isRefused = (error: unknown) =>
	error instanceof Error && error.message.includes(RATE_LIMIT_ERROR);

const warnRefused = (key: string, error: unknown) =>
	logger.warn({
		dedupeKey: "rate-limited",
		message:
			"Cloudflare KV refused to cache a value because its key was written to less than a second before",
		owner: PLUGIN_KEY,
		data: { key },
		error,
	});

/**
 * Writes a value. Cloudflare KV refuses more than one write a second to the same key. A refused value
 * with an expiry is a cached copy, so it is skipped. One without an expiry is tried again, after the
 * response when the runtime can: other places can read the old value for a minute either way. If it is
 * still refused then, newer writes have replaced it.
 */
const putValue = async (
	context: Pick<ServiceContext, "waitUntil">,
	binding: KvBinding,
	key: string,
	value: string,
	expirationTtl: number | undefined,
	attempt = 1,
): Promise<void> => {
	try {
		await binding.put(key, value, { expirationTtl });
	} catch (error) {
		if (!isRefused(error)) throw error;
		if (expirationTtl !== undefined) return warnRefused(key, error);
		if (attempt === MAX_ATTEMPTS) throw error;

		const delay =
			RETRY_DELAY_MS * 2 ** (attempt - 1) + Math.random() * RETRY_DELAY_MS;
		const retry = new Promise((resolve) => setTimeout(resolve, delay)).then(
			() => putValue({}, binding, key, value, expirationTtl, attempt + 1),
		);
		if (!context.waitUntil) return retry;
		context.waitUntil(
			retry.catch((error) => {
				if (!isRefused(error)) throw error;
				warnRefused(key, error);
			}),
		);
	}
};

export default putValue;
