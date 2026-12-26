import { isAiFeatureEnabled } from "../../../libs/config/ai-features.js";
import type { AiFeature } from "../../../types/response.js";
import type { ServiceFn } from "../../../utils/services/types.js";
import getConnectionStatus from "../../connection/status.js";

const toolkitFeatures = [
	"customGeneration",
	"altGeneration",
	"imageGeneration",
	"audioGeneration",
	"contentTranslation",
] as const satisfies readonly AiFeature[];

type ToolkitFeature = (typeof toolkitFeatures)[number];

/**
 * Unavailable features report whether config, the account connection or organization access blocks
 * them.
 */
export type AiFeatureAvailability =
	| { available: true; reason: null }
	| { available: false; reason: "config" | "connection" | "organization" };

/** Checks configuration and verified access for the current Lucid connection. */
const getAvailability: ServiceFn<
	[],
	Record<ToolkitFeature, AiFeatureAvailability>
> = async (context) => {
	const connection = await getConnectionStatus(context);
	if (connection.error) return connection;
	const { ai } = connection.data;

	const availability = (feature: ToolkitFeature): AiFeatureAvailability => {
		if (!isAiFeatureEnabled(context.config, feature)) {
			return { available: false, reason: "config" };
		}
		if (!ai) {
			return { available: false, reason: "connection" };
		}
		if (!isAiFeatureEnabled(context.config, feature, ai.features)) {
			return { available: false, reason: "organization" };
		}
		return { available: true, reason: null };
	};

	return {
		error: undefined,
		data: {
			customGeneration: availability("customGeneration"),
			altGeneration: availability("altGeneration"),
			imageGeneration: availability("imageGeneration"),
			audioGeneration: availability("audioGeneration"),
			contentTranslation: availability("contentTranslation"),
		},
	};
};

export default getAvailability;
