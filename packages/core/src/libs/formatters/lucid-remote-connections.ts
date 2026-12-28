import type { ConnectionStatus } from "@lucidcms/types";
import constants from "../../constants/constants.js";
import type { ServiceContext } from "../../utils/services/types.js";
import type { LucidRemoteConnections } from "../db/tables/index.js";
import type { Select } from "../db/types.js";
import { getLucidRemoteConfigFromEnv } from "../lucid-remote/origin.js";
import { connectionDisplaySchema } from "../lucid-remote/schema/connection.js";

/** Formats a connection row into its public, secret-free status payload. */
const formatStatus = (
	context: ServiceContext,
	row: Select<LucidRemoteConnections> | undefined,
): ConnectionStatus => {
	const display = connectionDisplaySchema.safeParse(row?.display).data;

	const status = row?.status ?? "disconnected";
	const errorKey = row?.error_key ?? null;

	return {
		status,
		managed: Boolean(context.config.connection?.key),
		connection: display?.connection ?? null,
		organization: display?.organization ?? null,
		ai: status === "connected" && !errorKey ? (display?.ai ?? null) : null,
		scope: constants.connection.scope,
		resource: getLucidRemoteConfigFromEnv(context.env).resource,
		lastAttempt: row?.last_attempt_at ?? null,
		lastVerified: row?.last_verified_at ?? null,
		errorKey,
		warning: status === "connected" && errorKey !== null,
	};
};

export default {
	formatStatus,
};
