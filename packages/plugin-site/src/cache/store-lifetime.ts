import { DEFAULT_STORE_LIFETIME_SECONDS } from "../constants.js";

/** Stores the expiry too, as some KV adapters round short TTLs up to their minimum. */
const storeLifetime = (seconds: number | null | undefined) => {
	const ttlSeconds = Math.min(
		seconds ?? DEFAULT_STORE_LIFETIME_SECONDS,
		DEFAULT_STORE_LIFETIME_SECONDS,
	);
	return { ttlSeconds, expiresAt: Date.now() + ttlSeconds * 1000 };
};

export default storeLifetime;
