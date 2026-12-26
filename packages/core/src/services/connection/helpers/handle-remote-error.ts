import { lucidRemoteConnectionsFormatter } from "../../../libs/formatters/index.js";
import type { LucidErrorData } from "../../../types/errors.js";
import type { ServiceContext } from "../../../utils/services/types.js";
import getAiAccess from "../get-ai-access.js";
import {
	persistLucidRemoteConnectionState,
	resolveEffectiveConnection,
} from "../storage.js";
import markConnectionRevoked from "./mark-revoked.js";

/**
 * Withdraws AI access on billing denials, rechecks disabled features and revokes rejected grants.
 * Pass the `grantEncrypted` the request's token came from, so a 401 for a grant that has since been
 * replaced, such as by reconnecting, leaves the new one.
 * @remarks Refreshes respect cooldown and transaction limits; callers do not replay generation requests.
 */
const handleRemoteError = async (
	context: ServiceContext,
	error: LucidErrorData,
	grantEncrypted: string | null,
) => {
	if (error.key === "ai_feature_disabled") {
		await getAiAccess(context, { refresh: true });
		return;
	}
	const denied = error.status === 403 && error.key === "billing_ai_required";
	if (!denied && error.status !== 401) return;

	const row = await resolveEffectiveConnection(context);
	if (row.error || !row.data) return;

	if (!denied) {
		await markConnectionRevoked(context, row.data.id, grantEncrypted);
		return;
	}

	const display = lucidRemoteConnectionsFormatter.parseDisplay(
		row.data.display,
	);
	if (!display?.ai.eligible) return;
	await persistLucidRemoteConnectionState(
		context,
		row.data.id,
		{ display: { ...display, ai: { eligible: false, features: [] } } },
		grantEncrypted,
	);
};

export default handleRemoteError;
