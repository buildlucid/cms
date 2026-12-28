import { isAiFeatureEnabled } from "../../../libs/config/ai-features.js";
import { copy } from "../../../libs/i18n/index.js";
import type { AiFeature } from "../../../types/response.js";
import type { ServiceFn } from "../../../utils/services/types.js";
import getConnectionStatus from "../../connection/status.js";

/**
 * Checks AI feature configuration and organization access.
 * @remarks `started` skips organization checks for existing work. Organization denials can trigger
 * an access refresh.
 */
const checkFeatureEnabled: ServiceFn<
	[
		{
			feature: AiFeature;
			started?: boolean;
		},
	],
	undefined
> = async (context, data) => {
	if (!isAiFeatureEnabled(context.config, data.feature)) {
		return {
			error: {
				type: "basic",
				status: 403,
				name: copy("server:core.ai.config.feature.disabled.name"),
				message: copy("server:core.ai.config.feature.disabled.message"),
			},
			data: undefined,
		};
	}

	if (data.started) {
		return {
			error: undefined,
			data: undefined,
		};
	}

	const access = await getConnectionStatus(context);
	if (access.error) return access;
	const current =
		access.data.ai &&
		!isAiFeatureEnabled(context.config, data.feature, access.data.ai.features)
			? await getConnectionStatus(context, { refresh: true })
			: access;
	if (current.error) return current;
	if (current.data.status === "revoked") {
		return {
			error: {
				type: "basic",
				status: 409,
				key: "connection_revoked",
				name: copy("server:core.connection.error.name"),
				message: copy("server:core.connection.revoked"),
			},
			data: undefined,
		};
	}
	if (!current.data.ai) {
		if (current.data.status !== "connected" && !current.data.errorKey) {
			return {
				error: {
					type: "basic",
					status: 409,
					key: "connection_not_connected",
					name: copy("server:core.connection.error.name"),
					message: copy("server:core.connection.not.connected"),
				},
				data: undefined,
			};
		}
		return {
			error: {
				type: "basic",
				status: 503,
				key: current.data.errorKey ?? "connection_unreachable",
				name: copy("server:core.connection.error.name"),
				message: copy("server:core.connection.failed"),
			},
			data: undefined,
		};
	}
	if (!current.data.ai.eligible) {
		return {
			error: {
				type: "basic",
				status: 403,
				key: "billing_ai_required",
				name: copy("server:core.ai.remote.required.name"),
				message: copy("server:core.ai.remote.required.message"),
			},
			data: undefined,
		};
	}
	if (
		!isAiFeatureEnabled(context.config, data.feature, current.data.ai.features)
	) {
		return {
			error: {
				type: "basic",
				status: 403,
				key: "ai_feature_disabled",
				name: copy("server:core.ai.remote.feature.disabled.name"),
				message: copy("server:core.ai.remote.feature.disabled.message"),
			},
			data: undefined,
		};
	}

	return {
		error: undefined,
		data: undefined,
	};
};

export default checkFeatureEnabled;
