import constants from "../../constants/constants.js";
import type { LucidRemoteConnections } from "../../libs/db/tables/index.js";
import type { Select } from "../../libs/db/types.js";
import { lucidRemoteConnectionsFormatter } from "../../libs/formatters/index.js";
import type { ConnectionStatus } from "../../types/response.js";
import { getUnixTimeSeconds } from "../../utils/helpers/time.js";
import type { ServiceFn } from "../../utils/services/types.js";
import {
	claimConnectionCheck,
	hasConnectionCredentials,
	resolveEffectiveConnection,
} from "./storage.js";
import verify from "./verify.js";

export type ConnectionCheck = {
	/** Reuse a connection the caller has already loaded. */
	connection?: Select<LucidRemoteConnections>;
	/** Use the shorter recheck interval after an AI access refusal. */
	refresh?: boolean;
};

/** Rechecks stale connections outside transactions. Access refusals can request an earlier check. */
const status: ServiceFn<[ConnectionCheck?], ConnectionStatus> = async (
	context,
	options,
) => {
	const resolved = options?.connection
		? { error: undefined, data: options.connection }
		: await resolveEffectiveConnection(context);
	if (resolved.error) return resolved;

	const snapshot = lucidRemoteConnectionsFormatter.formatStatus(
		context,
		resolved.data,
	);
	const maxAge = options?.refresh
		? constants.connection.aiAccessRefreshCooldownSeconds
		: constants.connection.statusRecheckIntervalSeconds;
	const lastChecked =
		snapshot.errorKey === null
			? snapshot.lastVerified
			: (snapshot.lastAttempt ?? snapshot.lastVerified);

	if (
		resolved.data &&
		!context.db.isTransaction &&
		hasConnectionCredentials(context, resolved.data) &&
		(lastChecked === null ||
			(snapshot.status === "connected" && !snapshot.ai && !snapshot.errorKey) ||
			getUnixTimeSeconds() - lastChecked >= maxAge)
	) {
		const claimed = await claimConnectionCheck(
			context,
			resolved.data.id,
			resolved.data.grant_encrypted,
		);
		if (claimed.error) return claimed;
		if (claimed.data) return verify(context, { connection: resolved.data });
	}

	return {
		error: undefined,
		data: snapshot,
	};
};

export default status;
