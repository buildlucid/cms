import { mediaGenerationOf } from "../../../libs/config/ai-features.js";
import { copy } from "../../../libs/i18n/index.js";
import { AiGenerationsRepository } from "../../../libs/repositories/index.js";
import type { MediaOrigin } from "../../../types/response.js";
import type { ServiceFn } from "../../../utils/services/types.js";

/** Resolves the generation linked to a new file. A manually assigned origin has no link. */
const resolveAiGeneration: ServiceFn<
	[
		{
			origin?: MediaOrigin;
			aiGenerationRequestId?: string;
		},
	],
	number | null
> = async (context, data) => {
	if (data.aiGenerationRequestId === undefined) {
		return { error: undefined, data: null };
	}
	if (data.origin === undefined) {
		return {
			error: {
				type: "basic",
				status: 400,
				errors: {
					origin: {
						code: "media_error",
						message: copy(
							"server:core.media.errors.ai.generation.origin.required",
						),
					},
				},
			},
			data: undefined,
		};
	}

	if (data.origin === "human") {
		return {
			error: {
				type: "basic",
				status: 400,
				errors: {
					aiGenerationRequestId: {
						code: "media_error",
						message: copy("server:core.media.errors.ai.generation.human"),
					},
				},
			},
			data: undefined,
		};
	}

	const AiGenerations = new AiGenerationsRepository(context.db);
	const aiGenerationRes = await AiGenerations.selectSingleByRequestId({
		requestId: data.aiGenerationRequestId,
		select: ["id", "feature_key", "status"],
	});
	if (aiGenerationRes.error) return aiGenerationRes;
	if (
		aiGenerationRes.data === undefined ||
		mediaGenerationOf(aiGenerationRes.data.feature_key) === undefined ||
		aiGenerationRes.data.status !== "success"
	) {
		return {
			error: {
				type: "basic",
				status: 400,
				errors: {
					aiGenerationRequestId: {
						code: "media_error",
						message: copy("server:core.media.errors.ai.generation.not.found"),
					},
				},
			},
			data: undefined,
		};
	}

	return {
		error: undefined,
		data: aiGenerationRes.data.id,
	};
};

export default resolveAiGeneration;
