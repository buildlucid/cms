import { getUnixTimeSeconds } from "../../../utils/helpers/time.js";
import type { ServiceContext } from "../../../utils/services/types.js";
import {
	persistConnectionGrantState,
	persistLucidRemoteConnectionState,
} from "../storage.js";

/**
 * Marks the connection revoked and clears a rejected grant, keeping its reusable client
 * registration. A rejected key leaves any grant, as Lucid didn't reject that. With `whileGrant`,
 * only while that grant is stored.
 */
const markConnectionRevoked = (
	context: ServiceContext,
	rowId: number,
	whileGrant?: string | null,
) => {
	const state = {
		status: "revoked" as const,
		lastAttempt: getUnixTimeSeconds(),
		errorKey: "connection_revoked",
	};
	return context.config.connection?.key
		? persistLucidRemoteConnectionState(context, rowId, state, whileGrant)
		: persistConnectionGrantState(context, rowId, null, state, whileGrant);
};

export default markConnectionRevoked;
