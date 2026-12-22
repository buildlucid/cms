import { logger } from "@lucidcms/core";
import { PLUGIN_KEY } from "../constants.js";
import type { KvBinding } from "../types.js";

const RATE_LIMIT_ERROR = "429 Too Many Requests";
const MAX_ATTEMPTS = 4;
const RETRY_DELAY_MS = 1000;

/**
 * Writes a value. Cloudflare KV refuses more than one write a second to the same key. A refused value
 * with an expiry is a cached copy, so it is skipped. One without an expiry is tried again.
 */
const putValue = async (
	binding: KvBinding,
	key: string,
	value: string,
	expirationTtl: number | undefined,
): Promise<void> => {
	for (let attempt = 1; ; attempt++) {
		try {
			await binding.put(key, value, { expirationTtl });
			return;
		} catch (error) {
			const rateLimited =
				error instanceof Error && error.message.includes(RATE_LIMIT_ERROR);
			if (!rateLimited) throw error;

			if (expirationTtl !== undefined) {
				logger.warn({
					dedupeKey: "rate-limited",
					message:
						"Cloudflare KV refused to cache a value because its key was written to less than a second before",
					owner: PLUGIN_KEY,
					data: { key },
					error,
				});
				return;
			}

			if (attempt === MAX_ATTEMPTS) throw error;
			const delay = RETRY_DELAY_MS * 2 ** (attempt - 1);
			await new Promise((resolve) =>
				setTimeout(resolve, delay + Math.random() * RETRY_DELAY_MS),
			);
		}
	}
};

export default putValue;
