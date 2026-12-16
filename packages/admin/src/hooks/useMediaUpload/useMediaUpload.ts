import type {
	ErrorResponse,
	MediaCropInput,
	MediaCropState,
	MediaImageMeta,
} from "@types";
import { createSignal } from "solid-js";
import api from "@/services/api";
import type { ImageMeta } from "@/utils/media-meta";
import { saveGeneratedMedia } from "@/utils/save-generated-media";
import { uploadMediaFile } from "@/utils/upload-session";

export interface PendingCrop {
	file: File;
	state: MediaCropState;
	imageMeta: ImageMeta | null;
	focalPoint?: MediaImageMeta["focalPoint"];
}

/** Stages files for one media save. Only the parent request registers the uploaded keys. */
export const useMediaUpload = () => {
	// ----------------------------------------
	// State & Hooks
	const session = api.media.useCreateUploadSession();
	const [errors, setErrors] = createSignal<ErrorResponse>();
	const [isLoading, setLoading] = createSignal(false);
	const [progress, setProgress] = createSignal(0);

	// ----------------------------------------
	// Functions
	const upload = async (file: File, scope: string, isPublic: boolean) => {
		const result = await uploadMediaFile({
			file,
			scope: `${scope}:${isPublic}`,
			start: () =>
				session.action.mutate({
					body: {
						fileName: file.name,
						mimeType: file.type,
						size: file.size,
						public: isPublic,
					},
				}),
			onProgress: setProgress,
		});
		if (result.error) setErrors(result.error);
		return result.data;
	};

	const prepare = async (input: {
		scope: string;
		public: boolean;
		file: File | null;
		aiGenerationRequestId?: string;
		crop?: PendingCrop | null;
	}) => {
		setErrors();
		setProgress(0);
		setLoading(true);
		try {
			let key: string | undefined;
			if (input.file) {
				const uploaded = input.aiGenerationRequestId
					? await saveGeneratedMedia({
							requestId: input.aiGenerationRequestId,
							public: input.public,
							onError: setErrors,
						})
					: await upload(input.file, input.scope, input.public);
				if (!uploaded) return null;
				key = uploaded;
			}
			const crop = input.crop;
			if (!crop) return { key, crop };
			const cropKey = await upload(
				crop.file,
				`${input.scope}:crop`,
				input.public,
			);
			if (!cropKey) return null;
			return {
				key,
				crop: {
					...crop.imageMeta,
					key: cropKey,
					fileName: crop.file.name,
					width: crop.imageMeta?.width ?? 1,
					height: crop.imageMeta?.height ?? 1,
					focalPoint: crop.focalPoint,
					state: crop.state,
				} satisfies MediaCropInput,
			};
		} finally {
			setLoading(false);
		}
	};

	return {
		prepare,
		errors,
		isLoading,
		progress,
		reset: () => {
			setErrors();
			setProgress(0);
		},
	};
};
