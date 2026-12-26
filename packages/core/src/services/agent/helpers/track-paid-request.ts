import type z from "zod";
import { copy } from "../../../libs/i18n/index.js";
import type { cmsAgentUsageSchema } from "../../../libs/lucid-remote/schema/ai.js";
import type {
	ServiceContext,
	ServiceResponse,
} from "../../../utils/services/types.js";
import getRequestDurationMs from "../../ai/helpers/get-request-duration-ms.js";
import reconcileUsage from "../reconcile-usage.js";
import isRequestRefused from "./is-request-refused.js";
import storeFailedUsage from "./store-failed-usage.js";
import storePendingUsage from "./store-pending-usage.js";
import storeUsage, { type PaidRequestRecord } from "./store-usage.js";

/**
 * Runs one paid Lucid request for an agent run and keeps its usage recoverable. `send` calls `start`
 * before anything can be charged, which records the request as pending. A success stores its usage.
 * New requests refused before billing settle immediately. Other failures need reconciliation.
 */
const trackPaidRequest = async <
	Data extends {
		connectionId: number;
		usage: z.infer<typeof cmsAgentUsageSchema>;
	},
>(
	context: ServiceContext,
	props: {
		record: PaidRequestRecord;
		signal: AbortSignal;
		send: (
			start: (connectionId: number) => ServiceResponse<undefined>,
		) => ServiceResponse<Data>;
	},
): ServiceResponse<Data> => {
	const startedAt = Date.now();
	let newConnectionId: number | undefined;
	const response = await props.send(async (connectionId) => {
		const pending = await storePendingUsage(context, {
			...props.record,
			connectionId,
		});
		if (pending.error) return pending;
		if (pending.data) newConnectionId = connectionId;
		return { error: undefined, data: undefined };
	});
	if (response.error) {
		const errorMessage = response.error.message
			? context.translate(response.error.message)
			: undefined;
		if (newConnectionId !== undefined && isRequestRefused(response.error)) {
			await storeFailedUsage(context, {
				...props.record,
				connectionId: newConnectionId,
				errorMessage:
					errorMessage ?? context.translate("server:agent.usage.uncharged"),
			});
		} else if (!props.signal.aborted) {
			await reconcileUsage(context, {
				requestId: props.record.requestId,
				errorMessage,
			});
		}
		return response;
	}

	const stored = await storeUsage(context, {
		...props.record,
		connectionId: response.data.connectionId,
		usage: response.data.usage,
		durationMs: getRequestDurationMs(startedAt),
	});
	if (stored.error) {
		return {
			data: undefined,
			error: {
				...stored.error,
				message: copy("server:agent.usage.store.failed"),
			},
		};
	}

	return response;
};

export default trackPaidRequest;
