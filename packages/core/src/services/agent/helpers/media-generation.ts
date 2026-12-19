import {
	createInteraction,
	type PendingInteraction,
} from "../../../libs/agent/interactions.js";
import { mediaGenerations } from "../../../libs/config/ai-features.js";
import type { ServiceContext } from "../../../utils/services/types.js";
import { editImageToolKey } from "../tools/edit-image/constants.js";
import { generateAudioToolKey } from "../tools/generate-audio/constants.js";
import { generateImageToolKey } from "../tools/generate-image/constants.js";
import { paidToolRequestId } from "./run-paid-tool-request.js";
import {
	toolFailure,
	type ToolOutcome,
	type ToolResult,
} from "./tool-outcome.js";
import { getPaidRequestStatus } from "./was-uncharged.js";

/** Creating and editing images share the same paid operation. */
export const mediaGenerationForTool = (key: string) => {
	if (key === generateImageToolKey || key === editImageToolKey) {
		return mediaGenerations["media.image.generate"];
	}
	if (key === generateAudioToolKey) {
		return mediaGenerations["media.audio.generate"];
	}
};

/** Only a confirmed uncharged provider failure can offer another paid attempt. */
export const mediaGenerationFailure = async (
	context: ServiceContext,
	props: {
		media: NonNullable<ReturnType<typeof mediaGenerationForTool>>;
		operationId: string;
		outcome: Extract<ToolResult, { failed: true }>;
		review?: PendingInteraction;
	},
): Promise<ToolOutcome> => {
	const { outcome, review } = props;
	const status = await getPaidRequestStatus(
		context,
		paidToolRequestId(props.media.feature.key, props.operationId),
	);
	if (status === "success") {
		return toolFailure(
			context.translate("server:agent.media.generate.charged"),
		);
	}

	const providerFailed =
		outcome.errorKey === "ai_provider_request_failed" ||
		outcome.errorKey === "ai_provider_invalid_response" ||
		outcome.errorKey === "ai_provider_retention_unavailable";
	if (
		status !== "failed" &&
		(providerFailed || (status === "pending" && !outcome.errorKey))
	) {
		return toolFailure(
			context.translate("server:agent.media.generate.unconfirmed"),
		);
	}
	if (!providerFailed || review?.answer?.action !== "submit") return outcome;

	const { widget, answer } = review;
	return {
		kind: "pending",
		pending: createInteraction({
			callId: widget.interaction.toolCallId,
			key: widget.key,
			version: widget.version,
			title: widget.interaction.title,
			placement: widget.interaction.placement,
			confirmation: widget.interaction.confirmation,
			data: { ...widget.data, ...answer.response },
			retryError: outcome.output.error,
		}),
	};
};
