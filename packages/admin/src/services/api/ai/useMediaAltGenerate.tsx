import type { AiGeneratedContent } from "@lucidcms/types";
import type { MediaAltGenerateResponse, ResponseBody } from "@types";
import { queryKeys } from "@/services/query-keys";
import request from "@/utils/request";
import serviceHelpers from "@/utils/service-helpers";

interface Params {
	signal?: AbortSignal;
	body: {
		/** Groups this attempt with others made in the same modal. */
		sessionId?: string;
		instructions?: string;
		previousResponses?: {
			instructions?: string;
			output: AiGeneratedContent<string>;
		}[];
		image: {
			data: string;
			mimeType: "image/webp";
			detail: "low" | "high" | "auto";
			filename?: string;
		};
		media: {
			id?: string | number;
			name?: string | Record<string, string>;
			alt?: string | Record<string, string>;
		};
		locale: {
			source?: string;
			target: string[] | null;
		};
	};
}

export const mediaAltGenerateReq = (params: Params) => {
	return request<ResponseBody<MediaAltGenerateResponse>>({
		url: "/api/v1/ai/media/alt",
		csrf: true,
		method: "POST",
		body: params.body,
		signal: params.signal,
	});
};

const useMediaAltGenerate = () => {
	return serviceHelpers.useMutationWrapper<
		Params,
		ResponseBody<MediaAltGenerateResponse>
	>({
		mutationFn: mediaAltGenerateReq,
		invalidates: [queryKeys.ai.usage(), queryKeys.ai.credits()],
	});
};

export default useMediaAltGenerate;
