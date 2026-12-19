import type {
	Media,
	MediaOwnedImageInput,
	MediaImageMeta,
	MediaTranslation,
} from "@types";
import { createMemo, createSignal, flush } from "solid-js";
import {
	type PendingCrop,
	useMediaUpload,
} from "@/hooks/useMediaUpload/useMediaUpload";
import api from "@/services/api";
import helpers from "@/utils/helpers";
import { getAudioMeta, getVideoMeta, type ImageMeta } from "@/utils/media-meta";

export const useCreateMedia = () => {
	const [getTitle, setTitle] = createSignal<MediaTranslation[]>([]);
	const [getAlt, setAlt] = createSignal<MediaTranslation[]>([]);
	const [getDescription, setDescription] = createSignal<MediaTranslation[]>([]);
	const [getSummary, setSummary] = createSignal<MediaTranslation[]>([]);
	const [getTranscript, setTranscript] = createSignal<MediaTranslation[]>([]);
	const [getFolderId, setFolderId] = createSignal<number | null | undefined>(
		undefined,
	);
	const [getPublic, setPublic] = createSignal<boolean>(true);
	const [getOwned, setOwned] = createSignal<boolean>(false);
	const upload = useMediaUpload();
	const createSingle = api.media.useCreateSingle();

	// -------------------------
	// Functions
	const createMedia = async (
		file: File | null,
		imageMeta: ImageMeta | null,
		options?: {
			ownedImage?: MediaOwnedImageInput | null;
			focalPoint?: MediaImageMeta["focalPoint"];
			origin?: Media["origin"];
			aiGenerationRequestId?: string;
			crop?: PendingCrop;
		},
	): Promise<Media | null> => {
		// oxlint-disable-next-line lucid/comments -- unflushed writes would be missing from the save
		// Callers often set fields just before saving, and reads only show those writes once they're flushed.
		flush();
		const owned = getOwned();
		const isPublic = owned ? false : getPublic();
		const mediaType = helpers.getMediaType(file?.type);
		const videoMeta =
			file && mediaType === "video" ? await getVideoMeta(file) : null;
		const audioMeta =
			file && mediaType === "audio" ? await getAudioMeta(file) : null;

		const staged = await upload.prepare({
			scope: "media:create",
			public: isPublic,
			file,
			aiGenerationRequestId: options?.aiGenerationRequestId,
			crop: mediaType === "image" ? options?.crop : undefined,
		});
		if (!staged) return null;
		const result = await createSingle.action.mutate({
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
			origin: options?.origin ?? "human",
			aiGenerationRequestId: options?.aiGenerationRequestId,
			folderId: owned ? null : (getFolderId() ?? null),
			owned,
			ownedImage: options?.ownedImage ?? undefined,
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
			focalPoint:
				mediaType === "image" ? (options?.focalPoint ?? undefined) : undefined,
			blurHash: mediaType === "image" ? imageMeta?.blurHash : undefined,
			averageColor: mediaType === "image" ? imageMeta?.averageColor : undefined,
			base64: mediaType === "image" ? imageMeta?.base64 : undefined,
			isDark: mediaType === "image" ? imageMeta?.isDark : undefined,
			isLight: mediaType === "image" ? imageMeta?.isLight : undefined,
			crop: staged.crop ?? undefined,
		});

		return result.data;
	};

	// -------------------------
	// Memos
	const isLoading = createMemo(
		() => createSingle.action.isPending || upload.isLoading(),
	);
	const errors = createMemo(() => upload.errors() ?? createSingle.errors());

	// -------------------------
	// Return
	return {
		createMedia,
		setTitle,
		setAlt,
		setDescription,
		setSummary,
		setTranscript,
		setFolderId,
		setPublic,
		setOwned,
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
			owned: getOwned,
		},
		reset: () => {
			setTitle([]);
			setAlt([]);
			setDescription([]);
			setSummary([]);
			setTranscript([]);
			setFolderId(undefined);
			setPublic(true);
			setOwned(false);
			upload.reset();
			createSingle.reset();
		},
	};
};
