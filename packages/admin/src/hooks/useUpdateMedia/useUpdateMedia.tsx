import type {
	Media,
	MediaOwnedImageInput,
	MediaImageMeta,
	MediaTranslation,
	MediaType,
} from "@types";
import { type Accessor, createMemo, createSignal, flush } from "solid-js";
import {
	type PendingCrop,
	useMediaUpload,
} from "@/hooks/useMediaUpload/useMediaUpload";
import api from "@/services/api";
import { getAudioMeta, getVideoMeta, type ImageMeta } from "@/utils/media-meta";

export const useUpdateMedia = (id: Accessor<number | undefined>) => {
	const [getTitle, setTitle] = createSignal<MediaTranslation[]>([]);
	const [getAlt, setAlt] = createSignal<MediaTranslation[]>([]);
	const [getDescription, setDescription] = createSignal<MediaTranslation[]>([]);
	const [getSummary, setSummary] = createSignal<MediaTranslation[]>([]);
	const [getTranscript, setTranscript] = createSignal<MediaTranslation[]>([]);
	const [getFolderId, setFolderId] = createSignal<number | null | undefined>(
		undefined,
	);
	const [getPublic, setPublic] = createSignal<boolean>(true);
	const [getFocalPoint, setFocalPoint] = createSignal<
		MediaImageMeta["focalPoint"] | undefined
	>(undefined);
	const upload = useMediaUpload();
	const updateSingle = api.media.useUpdateSingle();

	// -------------------------
	// Functions
	const updateMedia = async (
		file: File | null,
		imageMeta: ImageMeta | null,
		options?: {
			type: MediaType;
			ownedImage?: MediaOwnedImageInput | null;
			origin?: Media["origin"];
			aiGenerationRequestId?: string;
			crop?: PendingCrop | null;
		},
	): Promise<boolean> => {
		// oxlint-disable-next-line lucid/comments -- unflushed writes would be missing from the save
		// Callers often set fields just before saving, and reads only show those writes once they're flushed.
		flush();
		const mediaId = id();
		if (!mediaId) return false;

		const mediaType = options?.type ?? "unknown";
		const videoMeta =
			file && mediaType === "video" ? await getVideoMeta(file) : null;
		const audioMeta =
			file && mediaType === "audio" ? await getAudioMeta(file) : null;

		const staged = await upload.prepare({
			scope: `media:update:${mediaId}`,
			public: getPublic(),
			file,
			aiGenerationRequestId: options?.aiGenerationRequestId,
			crop: mediaType === "image" ? options?.crop : undefined,
		});
		if (!staged) return false;
		await updateSingle.action.mutate({
			id: mediaId,
			body: {
				key: staged.key,
				fileName: file?.name,
				title: getTitle(),
				alt: mediaType === "image" ? getAlt() : undefined,
				description:
					mediaType === "video" || mediaType === "audio"
						? getDescription()
						: undefined,
				summary: mediaType === "document" ? getSummary() : undefined,
				transcript: mediaType === "audio" ? getTranscript() : undefined,
				origin: file ? (options?.origin ?? "human") : options?.origin,
				aiGenerationRequestId: options?.aiGenerationRequestId,
				folderId: getFolderId() ?? null,
				width:
					mediaType === "image"
						? imageMeta?.width
						: mediaType === "video"
							? videoMeta?.width
							: undefined,
				height:
					mediaType === "image"
						? imageMeta?.height
						: mediaType === "video"
							? videoMeta?.height
							: undefined,
				duration:
					mediaType === "video" || mediaType === "audio"
						? (videoMeta?.duration ?? audioMeta?.duration ?? undefined)
						: undefined,
				focalPoint: mediaType === "image" ? getFocalPoint() : undefined,
				blurHash: mediaType === "image" ? imageMeta?.blurHash : undefined,
				averageColor:
					mediaType === "image" ? imageMeta?.averageColor : undefined,
				base64: mediaType === "image" ? imageMeta?.base64 : undefined,
				isDark: mediaType === "image" ? imageMeta?.isDark : undefined,
				isLight: mediaType === "image" ? imageMeta?.isLight : undefined,
				public: getPublic(),
				ownedImage: options?.ownedImage ?? undefined,
				posterId:
					mediaType === "video" && options?.ownedImage === null
						? null
						: undefined,
				darkVariantId:
					mediaType === "image" && options?.ownedImage === null
						? null
						: undefined,
				crop: staged.crop,
			},
		});

		return true;
	};

	// -------------------------
	// Memos
	const isLoading = createMemo(
		() => updateSingle.action.isPending || upload.isLoading(),
	);
	const errors = createMemo(() => upload.errors() ?? updateSingle.errors());

	// -------------------------
	// Return
	return {
		updateMedia,
		setTitle,
		setAlt,
		setDescription,
		setSummary,
		setTranscript,
		setFolderId,
		setPublic,
		setFocalPoint,
		errors: errors,
		isLoading: isLoading,
		uploadProgress: upload.progress,
		state: {
			title: getTitle,
			alt: getAlt,
			description: getDescription,
			summary: getSummary,
			transcript: getTranscript,
			folderId: getFolderId,
			public: getPublic,
			focalPoint: getFocalPoint,
		},
		reset: () => {
			setTitle([]);
			setAlt([]);
			setDescription([]);
			setSummary([]);
			setTranscript([]);
			setFolderId(undefined);
			setPublic(true);
			setFocalPoint(undefined);
			upload.reset();
			updateSingle.reset();
		},
	};
};
