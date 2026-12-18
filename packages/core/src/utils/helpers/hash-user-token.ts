import { createHash } from "node:crypto";

/**
 * Creates a deterministic SHA-256 hex digest for a token a user holds, such as a refresh, magic
 * link or setup token, so the raw token is never stored.
 */
const hashUserToken = (token: string): string =>
	createHash("sha256").update(token).digest("hex");

export default hashUserToken;
