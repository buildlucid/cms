import type {
	ErrorResponse,
	Media,
	MediaDarkVariant,
	MediaOwnedImageInput,
	MediaTranslation,
} from "@types";
import classNames from "classnames";
import { TbOutlineSun, TbOutlineMoon, TbOutlinePhoto } from "solid-icons/tb";
import {
	type Accessor,
	type Component,
	createEffect,
	createMemo,
	createSignal,
	For,
	Show,
	untrack,
} from "solid-js";
import Button from "@/components/Button/Button";
import DetailsList from "@/components/DetailsList/DetailsList";
import Drawer from "@/components/Drawer/Drawer";
import Input from "@/components/Input/Input";
import MediaLinkAccess from "@/components/MediaLinkAccess/MediaLinkAccess";
import MediaStatusPreview from "@/components/MediaStatusPreview/MediaStatusPreview";
import RadioCards from "@/components/RadioCards/RadioCards";
import Select from "@/components/Select/Select";
import { HdrPreviewContext } from "@/components/SingleFileUpload/useFilePreviewOptions";
import Tabs from "@/components/Tabs/Tabs";
import Textarea from "@/components/Textarea/Textarea";
import { useCreateMedia } from "@/hooks/useCreateMedia/useCreateMedia";
import { useHdrScreen } from "@/hooks/useHdrScreen/useHdrScreen";
import useMediaAltGeneration from "@/hooks/useMediaAltGeneration/useMediaAltGeneration";
import useMediaGeneration from "@/hooks/useMediaGeneration/useMediaGeneration";
import { useMediaUpload } from "@/hooks/useMediaUpload/useMediaUpload";
import useSingleFileUpload from "@/hooks/useSingleFileUpload/useSingleFileUpload";
import { useUpdateMedia } from "@/hooks/useUpdateMedia/useUpdateMedia";
import api from "@/services/api";
import contentLocaleStore from "@/store/contentLocaleStore/contentLocaleStore";
import T from "@/translations";
import dateHelpers from "@/utils/date-helpers";
import { getBodyError, getErrorObject } from "@/utils/error-helpers";
import helpers from "@/utils/helpers";
import { resolveStoredImageCropSource } from "@/utils/image-crop";
import { mediaFileDetails } from "@/utils/media-file-details";
import {
	acceptedGenerationTypes,
	mediaGenerationTypes,
} from "@/utils/media-generation";
import { mediaOriginOptions } from "@/utils/media-origin";
import mediaUrl from "@/utils/media-url";
import {
	getTranslation,
	recordToTranslations,
	updateTranslation,
} from "@/utils/translation-helpers";
import { captureVideoPosterFrame } from "@/utils/video-frame";

type MediaDrawerTab = "details" | "dark" | "poster" | "access" | "meta";

interface CreateUpdateMediaPanelProps {
	id?: Accessor<number | undefined>;
	/** Offers to make new uploads personal. Leave it off where media must go in content, such as the document editor. */
	allowOwned?: boolean;
	initialFile?: Accessor<File | null | undefined>;
	/** Opens media generation as soon as the drawer opens to create media. */
	openMediaGenerationOnCreate?: Accessor<boolean>;
	state: {
		open: boolean;
		setOpen: (_state: boolean) => void;
		parentFolderId: Accessor<number | string | undefined>;
		accept?: string;
		zIndex?: number;
	};
	callbacks?: {
		onSuccess?: (_media: Media) => void;
		onMediaGenerationOpened?: () => void;
	};
}

/** All three image editors start from the original file, even when previewing a crop. */
const storedFile = (media: Media | MediaDarkVariant) => {
	const file = {
		status: media.status,
		fullUrl: media.url,
		type: media.type,
		name: media.fileName ?? media.key,
		origin: media.origin,
		originLocked: media.originLocked,
	};
	if (media.type !== "image") {
		return {
			...file,
			url: media.url,
			mimeType: media.meta.mimeType,
			sources: media.type === "video" ? media.sources : undefined,
		};
	}
	const { source, crop } = resolveStoredImageCropSource(media);
	return {
		...file,
		hdrUrl: media.meta.hdr ? media.url : undefined,
		url: mediaUrl(media, "thumbnail-medium"),
		focalPointUrl: mediaUrl(media, "thumbnail-large"),
		originalUrl: source.url,
		originalPreviewUrl: crop ? mediaUrl(source, "thumbnail-medium") : undefined,
		originalFocalPointUrl: crop
			? mediaUrl(source, "thumbnail-large")
			: undefined,
		mimeType: source.meta.mimeType,
		width: source.meta.width,
		height: source.meta.height,
		focalPoint: media.meta.focalPoint ?? null,
		originalFocalPoint: source.meta.focalPoint ?? media.meta.focalPoint ?? null,
		crop,
	};
};

const CreateUpdateMediaDrawer: Component<CreateUpdateMediaPanelProps> = (
	props,
) => {
	// ------------------------------
	// State & Hooks
	let posterCaptureId = 0;
	let autoCapturedPoster: File | undefined;

	const [posterAlt, setPosterAlt] = createSignal<MediaTranslation[]>([]);
	const [posterSnapshotLoading, setPosterSnapshotLoading] = createSignal(false);
	const [scheme, setScheme] = createSignal<"light" | "dark">("light");
	const hdrScreen = useHdrScreen();
	const [showHdr, setShowHdr] = createSignal(true);
	const [hydratedMediaId, setHydratedMediaId] = createSignal<number>();
	const createMedia = useCreateMedia();
	const ownedUpload = useMediaUpload();
	const [saving, setSaving] = createSignal(false);
	const updateMedia = props.id ? useUpdateMedia(props.id) : null;
	const mediaAltGeneration = useMediaAltGeneration();
	const mediaGeneration = useMediaGeneration();

	const MediaFile = useSingleFileUpload({
		id: "file",
		disableRemoveCurrent: true,
		name: "file",
		accept: () =>
			panelMode() === "update"
				? media.data?.data.type === "image"
					? "image/*"
					: media.data?.data.type === "video"
						? "video/*"
						: media.data?.data.type === "audio"
							? "audio/*"
							: undefined
				: props.state.accept,
		required: true,
		errors: () => targetAction()?.errors(),
		progress: () => ({
			active:
				Boolean(targetAction()?.isLoading()) && targetUploadProgress() > 0,
			value: targetUploadProgress(),
		}),
		mediaGeneration: {
			types: () =>
				panelMode() === "update"
					? mediaGenerationTypes.filter(
							(type) => type === media.data?.data.type,
						)
					: acceptedGenerationTypes(props.state.accept),
			disabled: saving,
		},
		imageCrop: {
			enabled: () => currentMediaType() === "image",
			disabled: saving,
		},
	});

	const OwnedFile = useSingleFileUpload({
		id: "owned-image",
		name: "file",
		accept: "image/*",
		errors: () => ownedErrors(),
		progress: () => ({
			active: ownedUpload.isLoading() && ownedUpload.progress() > 0,
			value: ownedUpload.progress(),
		}),
		mediaGeneration: {
			types: () => ["image"],
			initialImage: () => mediaAltImage(),
			disabled: saving,
		},
		imageCrop: { disabled: saving },
	});

	// ---------------------------------
	// Memos
	const panelMode = createMemo(() => {
		return props.id === undefined ? "create" : "update";
	});
	const locales = createMemo(() => contentLocaleStore.get.locales);
	const editableLocales = createMemo(() =>
		locales().length
			? locales().map((locale) => ({ code: locale.code }))
			: [{ code: null }],
	);

	// ---------------------------------
	// Queries & Mutations
	const media = api.media.useGetSingle({
		queryParams: {
			location: {
				id: () => props.id?.(),
			},
		},
		enabled: () => panelMode() === "update" && props.state.open,
	});
	const existingImage = createMemo(() => {
		const item = media.data?.data;
		if (item?.type === "image") return item.darkVariant;
		return item?.type === "video" ? item.poster : null;
	});
	const storedPosterAlt = createMemo(() => {
		const item = media.data?.data;
		return item?.type === "video"
			? recordToTranslations(locales(), item.poster?.alt)
			: [];
	});
	const foldersHierarchy = api.mediaFolders.useGetHierarchy({
		queryParams: {},
	});

	// ---------------------------------
	// Memos
	//* Polls return new objects even when the file state is unchanged.
	const loadedMediaId = createMemo(() => media.data?.data.id);
	const loadedFileState = createMemo(
		() => {
			const item = media.data?.data;
			if (!item) return undefined;
			return {
				status: item.status,
				ownedStatus: existingImage()?.status,
				sources: item.type === "video" ? item.sources : undefined,
			};
		},
		{ equals: (a, b) => JSON.stringify(a) === JSON.stringify(b) },
	);
	//* personal and system media stays private and out of folders
	const isLibraryMedia = createMemo(() =>
		panelMode() === "create"
			? !createMedia.state.owned()
			: media.data?.data.ownership.type === "library",
	);
	const currentMediaType = createMemo(() => {
		if (MediaFile.getFile() !== null) {
			return helpers.getMediaType(MediaFile.getMimeType());
		}
		return media.data?.data.type;
	});
	const showAltInput = createMemo(() => currentMediaType() === "image");
	const showPosterInput = createMemo(() => currentMediaType() === "video");
	const showDescriptionInput = createMemo(() => {
		const type = currentMediaType();
		return type === "video" || type === "audio";
	});
	const showSummaryInput = createMemo(() => {
		return currentMediaType() === "document";
	});
	const showTranscriptInput = createMemo(() => {
		return currentMediaType() === "audio";
	});
	const hasOwnedImage = createMemo(
		() =>
			!OwnedFile.getRemovedCurrent() &&
			(OwnedFile.getFile() !== null || existingImage() != null),
	);
	const showPosterAltInput = createMemo(
		() => showPosterInput() && hasOwnedImage(),
	);
	const mediaAltImage = createMemo(() => {
		if (!showAltInput()) return null;

		const file = MediaFile.getFile();
		if (file) return { file, filename: file.name };

		if (media.data?.data.type === "image" && media.data.data.url) {
			return {
				url: media.data.data.url,
				filename: media.data.data.fileName ?? media.data.data.key,
			};
		}

		return null;
	});
	const posterAltImage = createMemo(() => {
		if (!showPosterAltInput()) return null;

		const file = OwnedFile.getFile();
		if (file) return { file, filename: file.name };

		const poster = existingImage();
		if (poster?.url) {
			return {
				url: poster.url,
				filename: poster.fileName ?? poster.key,
			};
		}

		return null;
	});
	const ownedMeta = createMemo(() => {
		const file = OwnedFile.getCropFile() ?? OwnedFile.getFile();
		if (file) {
			return { fileSize: file.size, extension: file.name.split(".").pop() };
		}
		const image = existingImage();
		if (!image || OwnedFile.getRemovedCurrent()) return null;
		return OwnedFile.getCropRemoved()
			? resolveStoredImageCropSource(image).source.meta
			: image.meta;
	});
	const ownedDetails = createMemo(() => {
		const meta = ownedMeta();
		if (!meta) return;
		const { summary, dimensions } = mediaFileDetails(meta);
		return [summary, dimensions].filter(Boolean).join(" · ");
	});
	const posterSnapshotSource = createMemo(() => {
		if (!showPosterInput() || hasOwnedImage()) return null;

		const file = MediaFile.getFile();
		if (file && helpers.getMediaType(file.type) === "video") {
			return file;
		}

		//* Capture frames from ready videos served directly by Lucid.
		const stored = media.data?.data;
		if (
			stored?.type === "video" &&
			stored.status === "ready" &&
			stored.sources.length === 1 &&
			stored.sources[0]?.url === stored.url
		) {
			return {
				url: stored.url,
				fileName: stored.fileName ?? stored.key,
			};
		}

		return null;
	});
	const fileSizeMeta = createMemo(() => {
		const values = [
			helpers.bytesToSize(media.data?.data.meta.fileSize ?? 0),
			ownedMeta()?.fileSize !== undefined
				? helpers.bytesToSize(ownedMeta()?.fileSize)
				: undefined,
		].filter(Boolean);
		return values.join(", ");
	});
	const extensionMeta = createMemo(() => {
		const values = [
			media.data?.data.meta.extension,
			ownedMeta()?.extension,
		].filter(Boolean);
		return values.join(", ");
	});
	const storedImageMeta = createMemo(() => {
		const item = media.data?.data;
		return item?.type === "image" ? item.meta : null;
	});
	const mediaDimensions = createMemo(() => {
		const item = media.data?.data;
		if (item?.type !== "image" && item?.type !== "video") return null;
		if (item.meta.width === null || item.meta.height === null) return null;

		return `${item.meta.width} × ${item.meta.height}`;
	});
	const mediaDuration = createMemo(() => {
		const item = media.data?.data;
		if (item?.type !== "video" && item?.type !== "audio") return null;

		return helpers.formatMediaDuration(item.meta.duration);
	});
	const mediaFocalPoint = createMemo(() => {
		const point = storedImageMeta()?.focalPoint;
		if (!point) return null;

		return `${Math.round(point.x * 100)}%, ${Math.round(point.y * 100)}%`;
	});

	const folderOptions = createMemo(() => {
		const folders = foldersHierarchy.data?.data || [];
		const sorted = folders
			.slice()
			.sort((a, b) => (a.meta?.order ?? 0) - (b.meta?.order ?? 0))
			.map((f) => {
				let label = f.meta?.label ?? f.title;
				if (f.meta?.level && f.meta?.level > 0) label = `| ${label}`;
				return { value: f.id, label: label };
			});

		return [{ value: undefined, label: T()("media.folders.none") }, ...sorted];
	});

	const resolvedDefaultFolderId = createMemo(() => {
		const d = props.state.parentFolderId();
		if (d === undefined || d === "") return undefined;
		return typeof d === "string" ? Number.parseInt(d, 10) : d;
	});

	const targetAction = createMemo(() =>
		panelMode() === "create" ? createMedia : updateMedia,
	);
	const mutateErrors = createMemo(
		() => ownedUpload.errors() ?? targetAction()?.errors(),
	);
	const ownedErrors = createMemo(() => {
		const error = targetAction()?.errors();
		const errors = getBodyError<ErrorResponse["errors"]>("ownedImage", error);
		return (
			ownedUpload.errors() ??
			(error && errors ? { ...error, errors } : undefined)
		);
	});

	const hasTranslationErrors = createMemo(() => {
		const titleErrors = getBodyError("title", mutateErrors())?.children;
		const altErrors = getBodyError("alt", mutateErrors())?.children;
		const descriptionErrors = getBodyError(
			"description",
			mutateErrors(),
		)?.children;
		const summaryErrors = getBodyError("summary", mutateErrors())?.children;
		const transcriptErrors = getBodyError(
			"transcript",
			mutateErrors(),
		)?.children;
		return (
			(titleErrors && titleErrors.length > 0) ||
			(altErrors && altErrors.length > 0) ||
			(descriptionErrors && descriptionErrors.length > 0) ||
			(summaryErrors && summaryErrors.length > 0) ||
			(transcriptErrors && transcriptErrors.length > 0)
		);
	});
	const hasDetailsErrors = createMemo(() => {
		return (
			Boolean(getBodyError("origin", mutateErrors())) ||
			Boolean(getBodyError("translations", mutateErrors())) ||
			Boolean(getBodyError("title", mutateErrors())) ||
			Boolean(getBodyError("alt", mutateErrors())) ||
			Boolean(getBodyError("description", mutateErrors())) ||
			Boolean(getBodyError("summary", mutateErrors())) ||
			Boolean(getBodyError("transcript", mutateErrors()))
		);
	});
	const hasAccessErrors = createMemo(() => {
		return (
			Boolean(getBodyError("folderId", mutateErrors())) ||
			Boolean(getBodyError("public", mutateErrors()))
		);
	});
	const hasOwnedErrors = createMemo(() => {
		return Boolean(
			getBodyError("posterId", mutateErrors()) ||
			getBodyError("darkVariantId", mutateErrors()) ||
			ownedErrors(),
		);
	});
	const showAccessTab = createMemo(() => {
		return (props.allowOwned && panelMode() === "create") || isLibraryMedia();
	});
	const visibleTabs = createMemo<MediaDrawerTab[]>(() => {
		const tabs: MediaDrawerTab[] = ["details"];
		if (showPosterInput()) tabs.push("poster");
		if (currentMediaType() === "image") tabs.push("dark");
		if (showAccessTab()) tabs.push("access");
		if (props.id !== undefined) tabs.push("meta");
		return tabs;
	});
	//* Fall back to details when the selected tab is hidden.
	const [activeTab, setActiveTab] = createSignal<MediaDrawerTab>(
		(current = "details") =>
			visibleTabs().includes(current) ? current : "details",
	);
	const originFile = createMemo(() => {
		if (activeTab() === "details" && currentMediaType()) return MediaFile;
		if (
			(activeTab() === "poster" || activeTab() === "dark") &&
			hasOwnedImage()
		) {
			return OwnedFile;
		}
	});

	// Compare pending edits without changing which file the compact controls edit.
	const previewScheme = () => (hasOwnedImage() ? scheme() : "light");
	const compareImage = createMemo(() => {
		if (activeTab() !== "dark") return;
		return previewScheme() === "dark"
			? OwnedFile.getPreview()
			: MediaFile.getPreview();
	});

	const compareHdrUrl = () =>
		hdrScreen() ? compareImage()?.hdrUrl : undefined;

	const targetUploadProgress = createMemo(
		() => targetAction()?.uploadProgress() ?? 0,
	);
	const targetState = createMemo(() => {
		return targetAction()?.state;
	});

	const MediaAltGenerationButton = mediaAltGeneration.createActionButton({
		image: mediaAltImage,
		media: () => ({
			id: media.data?.data.id,
			name: targetState()?.title(),
			alt: targetState()?.alt(),
		}),
		locales,
		setAlt: (value) => {
			targetAction()?.setAlt(value);
		},
		disabled: saving,
	});

	const PosterAltGenerationButton = mediaAltGeneration.createActionButton({
		image: posterAltImage,
		media: () => ({
			id: existingImage()?.id,
			name: [],
			alt: posterAlt(),
		}),
		locales,
		setAlt: setPosterAlt,
		disabled: saving,
	});
	const mutateIsLoading = createMemo(() => {
		return (
			saving() || mediaAltGeneration.isLoading() || mediaGeneration.isLoading()
		);
	});

	const updateData = createMemo(() => {
		const state = targetState();
		const item = media.data?.data;
		const image = existingImage();
		const { changed, data } = helpers.updateData(
			{
				title: recordToTranslations(locales(), item?.title),
				alt:
					item?.type === "image"
						? recordToTranslations(locales(), item.alt)
						: undefined,
				description: showDescriptionInput()
					? item?.type === "video" || item?.type === "audio"
						? recordToTranslations(locales(), item.description)
						: []
					: undefined,
				summary: showSummaryInput()
					? item?.type === "document"
						? recordToTranslations(locales(), item.summary)
						: []
					: undefined,
				transcript: showTranscriptInput()
					? item?.type === "audio"
						? recordToTranslations(locales(), item.transcript)
						: []
					: undefined,
				folderId: item?.folderId ?? null,
				public: item?.public ?? true,
				origin: item?.origin,
				ownedOrigin: image?.origin,
				ownedImageId: image?.id ?? null,
				focalPoint:
					item?.type === "image" ? (item.meta.focalPoint ?? null) : undefined,
				posterAlt: showPosterAltInput() ? storedPosterAlt() : undefined,
				ownedFocalPoint: hasOwnedImage()
					? (image?.meta.focalPoint ?? null)
					: undefined,
			},
			{
				title: state?.title(),
				alt: showAltInput() ? state?.alt() : undefined,
				description: showDescriptionInput() ? state?.description() : undefined,
				summary: showSummaryInput() ? state?.summary() : undefined,
				transcript: showTranscriptInput() ? state?.transcript() : undefined,
				folderId: state?.folderId(),
				public: state?.public(),
				origin: MediaFile.getOrigin(),
				ownedOrigin: hasOwnedImage() ? OwnedFile.getOrigin() : undefined,
				ownedImageId: OwnedFile.getRemovedCurrent()
					? null
					: (image?.id ?? null),
				focalPoint:
					currentMediaType() === "image"
						? MediaFile.getFocalPoint()
						: undefined,
				posterAlt: showPosterAltInput() ? posterAlt() : undefined,
				ownedFocalPoint: hasOwnedImage()
					? OwnedFile.getFocalPoint()
					: undefined,
			},
		);

		let resChanged = changed;
		if (MediaFile.getFile()) resChanged = true;
		if (MediaFile.getCropFile() || MediaFile.getCropRemoved()) {
			resChanged = true;
		}
		if (OwnedFile.getFile()) resChanged = true;
		if (OwnedFile.getCropFile() || OwnedFile.getCropRemoved()) {
			resChanged = true;
		}

		return {
			changed: resChanged,
			data: data,
		};
	});

	const mutateIsDisabled = createMemo(() => {
		if (panelMode() === "create") {
			return MediaFile.getFile() === null;
		}
		const id = loadedMediaId();
		if (id === undefined || hydratedMediaId() !== id) return true;
		return !updateData().changed;
	});

	const panelContent = createMemo(() => {
		if (panelMode() === "create") {
			return {
				title: T()("panels.media.create.title"),
				submit: T()("common.upload"),
			};
		}
		return {
			title: T()("panels.media.update.title"),
			submit: T()("common.update"),
		};
	});
	const panelFetchState = createMemo(() => {
		if (panelMode() === "create") {
			return {
				isLoading: foldersHierarchy.isLoading,
				isError: foldersHierarchy.isError,
			};
		}
		//* a failed background poll keeps showing the media it already has
		return {
			isLoading:
				media.isLoading ||
				(media.isFetching && hydratedMediaId() !== loadedMediaId()) ||
				foldersHierarchy.isLoading,
			isError:
				(media.isError && media.data === undefined) || foldersHierarchy.isError,
		};
	});

	// ---------------------------------
	// Functions
	function inputError(index: number) {
		const errors = getBodyError("translations", mutateErrors())?.children;
		if (errors) return errors[index];
		return undefined;
	}
	function posterAltError(index: number) {
		const errors = getBodyError("alt", ownedErrors())?.children;
		if (errors) return errors[index];
		return undefined;
	}
	function descriptionError(index: number) {
		const errors = getBodyError("description", mutateErrors())?.children;
		if (errors) return errors[index];
		return undefined;
	}
	function summaryError(index: number) {
		const errors = getBodyError("summary", mutateErrors())?.children;
		if (errors) return errors[index];
		return undefined;
	}
	function transcriptError(index: number) {
		const errors = getBodyError("transcript", mutateErrors())?.children;
		if (errors) return errors[index];
		return undefined;
	}
	function tabLabel(tab: MediaDrawerTab) {
		if (tab === "details") return T()("common.details");
		if (tab === "dark") return T()("media.dark.label");
		if (tab === "poster") return T()("media.poster.label");
		if (tab === "access") return T()("common.access");
		return T()("common.meta");
	}
	function tabHasError(tab: MediaDrawerTab) {
		if (tab === "details") return hasDetailsErrors();
		if (tab === "poster" || tab === "dark") return hasOwnedErrors();
		if (tab === "access") return hasAccessErrors();
		return false;
	}
	async function createPosterSnapshot() {
		const source = posterSnapshotSource();
		if (!source) return;

		const captureId = ++posterCaptureId;
		setPosterSnapshotLoading(true);

		try {
			const posterFile = await captureVideoPosterFrame(source);
			if (captureId !== posterCaptureId || posterFile === null) return;
			if (posterSnapshotSource() === null) return;

			OwnedFile.setGetFile(posterFile);
			OwnedFile.setGetRemovedCurrent(false);
			OwnedFile.setFocalPoint(null);
			autoCapturedPoster = posterFile;
		} catch (_error) {
			return;
		} finally {
			if (captureId === posterCaptureId) setPosterSnapshotLoading(false);
		}
	}
	/** Stage changed files only. The parent request saves the image and its crop together. */
	async function prepareOwnedImage(): Promise<{
		ownedImage?: MediaOwnedImageInput | null;
	} | null> {
		ownedUpload.reset();
		const image = existingImage();
		if (OwnedFile.getRemovedCurrent()) {
			return { ownedImage: image ? null : undefined };
		}
		const file = OwnedFile.getFile();
		if (!image && !file) return {};
		const crop = await OwnedFile.getPendingCrop();
		const focalPoint = OwnedFile.getFocalPoint();
		const alt = showPosterInput() ? posterAlt() : undefined;
		if (image && !file && crop === undefined) {
			const { changed } = helpers.updateData(
				{
					alt: showPosterInput() ? storedPosterAlt() : undefined,
					focalPoint: image.meta.focalPoint,
					origin: image.origin,
				},
				{ alt, focalPoint, origin: OwnedFile.getOrigin() },
			);
			if (!changed) return {};
		}
		const provenance = OwnedFile.getFileProvenance();
		const imageMeta = await OwnedFile.getImageMeta();
		const staged = await ownedUpload.prepare({
			scope: `media:owned:${props.id?.() ?? "new"}`,
			public: isLibraryMedia() && (targetState()?.public() ?? true),
			file,
			crop,
			aiGenerationRequestId: provenance?.aiGenerationRequestId,
		});
		if (!staged) return null;
		const details = {
			...imageMeta,
			origin: file ? (provenance?.origin ?? "human") : provenance?.origin,
			aiGenerationRequestId: provenance?.aiGenerationRequestId,
			alt,
			focalPoint,
			crop: staged.crop,
		};
		if (image) {
			return {
				ownedImage: {
					...details,
					id: image.id,
					key: staged.key,
					fileName: file?.name,
				},
			};
		}
		if (!file || !staged.key) return null;
		return { ownedImage: { ...details, key: staged.key, fileName: file.name } };
	}

	// ---------------------------------
	// Handlers
	const onSubmit = async () => {
		if (mutateIsLoading()) return;
		setSaving(true);
		try {
			const owned = await prepareOwnedImage();
			if (!owned) return;
			const file = MediaFile.getFile();
			const imageMeta = await MediaFile.getImageMeta();
			const crop = await MediaFile.getPendingCrop();
			const focalPoint =
				currentMediaType() === "image" ? MediaFile.getFocalPoint() : undefined;
			const details = { ...owned, ...MediaFile.getFileProvenance() };
			if (panelMode() === "create") {
				const created = await createMedia.createMedia(file, imageMeta, {
					...details,
					focalPoint,
					crop: crop ?? undefined,
				});
				if (!created) return;
				props.callbacks?.onSuccess?.(created);
			} else {
				updateMedia?.setFocalPoint(focalPoint);
				const success = await updateMedia?.updateMedia(file, imageMeta, {
					...details,
					type: currentMediaType() ?? "unknown",
					crop,
				});
				if (!success) return;
			}
			props.state.setOpen(false);
		} finally {
			setSaving(false);
		}
	};

	// ---------------------------------
	// Effects
	// A new file type changes what the second upload represents.
	createEffect(currentMediaType, (type, previous) => {
		if (previous && type !== previous && panelMode() === "create") {
			OwnedFile.reset();
			ownedUpload.reset();
			setPosterAlt([]);
		}
	});
	createEffect(
		() => [MediaFile.getFile(), props.state.open] as const,
		([file, panelOpen]) => {
			const captureId = ++posterCaptureId;

			if (!panelOpen || !file || helpers.getMediaType(file.type) !== "video") {
				untrack(() => {
					if (
						autoCapturedPoster &&
						OwnedFile.getFile() === autoCapturedPoster
					) {
						OwnedFile.setGetFile(null);
						OwnedFile.setFocalPoint(null);
					}
					autoCapturedPoster = undefined;
				});
				return;
			}
			if (untrack(existingImage)) return;

			const shouldCapture = untrack(() => {
				const currentOwnedFile = OwnedFile.getFile();
				return (
					currentOwnedFile === null || currentOwnedFile === autoCapturedPoster
				);
			});
			if (!shouldCapture) return;

			void captureVideoPosterFrame(file)
				.then((posterFile) => {
					if (
						captureId !== posterCaptureId ||
						posterFile === null ||
						MediaFile.getFile() !== file
					) {
						return;
					}

					const currentOwnedFile = OwnedFile.getFile();
					if (
						currentOwnedFile !== null &&
						currentOwnedFile !== autoCapturedPoster
					) {
						return;
					}

					OwnedFile.setGetFile(posterFile);
					OwnedFile.setGetRemovedCurrent(false);
					OwnedFile.setFocalPoint(null);
					autoCapturedPoster = posterFile;
				})
				.catch(() => {
					if (captureId !== posterCaptureId) return;
				});
		},
	);

	createEffect(
		// Wait for the opening refresh. Later polls must leave unsaved edits intact.
		() =>
			[
				props.state.open,
				panelMode(),
				loadedMediaId(),
				media.isFetching,
			] as const,
		([open, mode, id, fetching]) => {
			if (
				!open ||
				id === undefined ||
				mode !== "update" ||
				fetching ||
				untrack(hydratedMediaId) === id
			) {
				return;
			}
			untrack(() => {
				const mediaData = media.data?.data;
				if (!mediaData) return;

				updateMedia?.setTitle(recordToTranslations(locales(), mediaData.title));
				updateMedia?.setAlt(
					mediaData.type === "image"
						? recordToTranslations(locales(), mediaData.alt)
						: [],
				);
				updateMedia?.setDescription(
					mediaData.type === "video" || mediaData.type === "audio"
						? recordToTranslations(locales(), mediaData.description)
						: [],
				);
				updateMedia?.setSummary(
					mediaData.type === "document"
						? recordToTranslations(locales(), mediaData.summary)
						: [],
				);
				updateMedia?.setTranscript(
					mediaData.type === "audio"
						? recordToTranslations(locales(), mediaData.transcript)
						: [],
				);
				updateMedia?.setFolderId(mediaData.folderId ?? null);
				updateMedia?.setPublic(mediaData.public ?? true);
				const image = existingImage();
				setPosterAlt(storedPosterAlt());
				MediaFile.reset();
				MediaFile.setCurrentFile(storedFile(mediaData));
				OwnedFile.reset();
				if (image) OwnedFile.setCurrentFile(storedFile(image));
				setHydratedMediaId(mediaData.id);
			});
		},
	);
	//* Refresh the preview when processing status or playback sources change.
	createEffect(
		loadedFileState,
		(state) => {
			if (!state || untrack(() => hydratedMediaId() !== loadedMediaId())) {
				return;
			}
			MediaFile.updateCurrentFile({
				status: state.status,
				sources: state.sources,
			});
			if (state.ownedStatus) {
				OwnedFile.updateCurrentFile({ status: state.ownedStatus });
			}
		},
		{ defer: true },
	);

	createEffect(
		() => [panelMode(), props.state.open, resolvedDefaultFolderId()] as const,
		([mode, open, newFolderId]) => {
			if (mode !== "create" || !open) return;
			if (untrack(createMedia.state.folderId) !== newFolderId) {
				createMedia.setFolderId(newFolderId);
			}
		},
	);

	createEffect(
		() =>
			props.state.open && panelMode() === "create"
				? props.initialFile?.()
				: undefined,
		(initialFile) => {
			if (!initialFile || untrack(MediaFile.getFile) === initialFile) return;
			MediaFile.setGetFile(initialFile);
			MediaFile.setGetRemovedCurrent(false);
			MediaFile.setFocalPoint(null);
		},
	);

	createEffect(
		() =>
			props.state.open &&
			panelMode() === "create" &&
			props.openMediaGenerationOnCreate?.() === true,
		(openGeneration) => {
			if (!openGeneration) return;
			untrack(() => {
				props.callbacks?.onMediaGenerationOpened?.();
				MediaFile.openMediaGeneration();
			});
		},
	);

	// ---------------------------------
	// Render
	return (
		<Drawer.Root
			open={props.state.open}
			onOpenChange={props.state.setOpen}
			loading={panelFetchState().isLoading}
			error={
				panelFetchState().isError ? T()("errors.generic.message") : undefined
			}
			initialLocale={panelMode() === "create" ? "default" : "active"}
			onReset={() => {
				createMedia.reset();
				ownedUpload.reset();
				updateMedia?.reset();

				MediaFile.reset();
				OwnedFile.reset();
				posterCaptureId += 1;
				autoCapturedPoster = undefined;
				setPosterSnapshotLoading(false);
				setPosterAlt([]);
				setScheme("light");
				setShowHdr(true);
				setHydratedMediaId(undefined);
				setActiveTab("details");
			}}
			zIndex={props.state.zIndex}
		>
			{(contentLocale) => (
				<HdrPreviewContext
					value={{
						supported: hdrScreen,
						show: showHdr,
						canToggle: () => activeTab() !== "dark",
						toggle: () => setShowHdr((value) => !value),
					}}
				>
					<Drawer.Header>
						<Drawer.Title>{panelContent().title}</Drawer.Title>
						<Drawer.LocaleSelect invalid={hasTranslationErrors()} />
					</Drawer.Header>
					<Drawer.Form onSubmit={onSubmit}>
						<Drawer.Body stack>
							<Show when={compareImage()} fallback={<MediaFile.Render />}>
								{(image) => (
									<div class="overflow-hidden rounded-lg border border-border">
										<div class="rectangle-background relative h-48 md:h-64">
											<Show
												when={image().status === "ready"}
												fallback={
													<MediaStatusPreview
														status={image().status ?? "failed"}
													/>
												}
											>
												<img
													src={compareHdrUrl() ?? image().url}
													alt={image().name ?? ""}
													class={classNames(
														"relative z-10 size-full object-contain p-4",
														{
															"[dynamic-range-limit:standard]":
																compareHdrUrl() !== undefined && !showHdr(),
														},
													)}
												/>
											</Show>
										</div>

										<div class="flex items-center justify-between gap-2 border-t border-border bg-card p-2">
											<span class="ps-1 text-ui text-muted">
												{T()("media.dark.preview")}
											</span>
											{/* Offset the tab track's border to match the Details toolbar. */}
											<Tabs.Root
												size="xs"
												class="-my-px"
												label={T()("media.dark.preview")}
												value={previewScheme()}
												onChange={setScheme}
												items={[
													{
														value: "light",
														label: T()(
															"settings.interface.cms.appearance.light",
														),
														icon: <TbOutlineSun size={14} />,
													},
													{
														value: "dark",
														disabled: !hasOwnedImage(),
														label: T()(
															"settings.interface.cms.appearance.dark",
														),
														icon: <TbOutlineMoon size={14} />,
													},
												]}
											/>
										</div>
									</div>
								)}
							</Show>
							<Drawer.Tabs
								items={visibleTabs().map((tab) => ({
									value: tab,
									label: tabLabel(tab),
									invalid: tabHasError(tab),
								}))}
								value={activeTab()}
								onChange={(tab) => {
									setScheme("light");
									setActiveTab(tab);
								}}
							/>
							<Show when={activeTab() === "poster" || activeTab() === "dark"}>
								<div role="group" aria-label={tabLabel(activeTab())}>
									<OwnedFile.Render
										compact={{
											emptyLabel: showPosterInput()
												? T()("media.poster.none.selected")
												: T()("media.dark.none.selected"),
											details: ownedDetails(),
											emptyAction: (
												<Show when={posterSnapshotSource()}>
													<Button
														variant="outline"
														size="xs"
														onClick={createPosterSnapshot}
														loading={posterSnapshotLoading()}
														disabled={mutateIsLoading()}
													>
														<TbOutlinePhoto
															class="size-3 @max-md/upload:hidden"
															aria-hidden="true"
														/>
														{T()("media.poster.snapshot.create")}
													</Button>
												</Show>
											),
										}}
									/>
								</div>
							</Show>
							<Show when={activeTab() === "details"}>
								<For each={editableLocales()}>
									{(locale, index) => (
										<Show when={locale.code === (contentLocale() ?? null)}>
											<Input
												id={`name-${locale.code}`}
												value={
													getTranslation(targetState()?.title(), locale.code) ||
													""
												}
												onChange={(val) => {
													updateTranslation(targetAction()?.setTitle, {
														localeCode: locale.code,
														value: val,
													});
												}}
												name={`name-${locale.code}`}
												type="text"
												label={T()("common.name")}
												errors={getErrorObject(inputError(index())?.name)}
												autocomplete="off"
											/>
											<Show when={showAltInput()}>
												<Textarea
													id={`alt-${locale.code}`}
													value={
														getTranslation(targetState()?.alt(), locale.code) ||
														""
													}
													onChange={(val) => {
														updateTranslation(targetAction()?.setAlt, {
															localeCode: locale.code,
															value: val,
														});
													}}
													name={`alt-${locale.code}`}
													label={T()("common.alt")}
													errors={getErrorObject(inputError(index())?.alt)}
													rows={3}
													labelEnd={<MediaAltGenerationButton />}
												/>
											</Show>
											<Show when={showDescriptionInput()}>
												<Textarea
													id={`description-${locale.code}`}
													value={
														getTranslation(
															targetState()?.description(),
															locale.code,
														) || ""
													}
													onChange={(val) => {
														updateTranslation(targetAction()?.setDescription, {
															localeCode: locale.code,
															value: val,
														});
													}}
													name={`description-${locale.code}`}
													label={T()("common.description")}
													errors={getErrorObject(descriptionError(index()))}
												/>
											</Show>
											<Show when={showSummaryInput()}>
												<Textarea
													id={`summary-${locale.code}`}
													value={
														getTranslation(
															targetState()?.summary(),
															locale.code,
														) || ""
													}
													onChange={(val) => {
														updateTranslation(targetAction()?.setSummary, {
															localeCode: locale.code,
															value: val,
														});
													}}
													name={`summary-${locale.code}`}
													label={T()("common.summary")}
													errors={getErrorObject(summaryError(index()))}
												/>
											</Show>
											<Show when={showTranscriptInput()}>
												<Textarea
													id={`transcript-${locale.code}`}
													value={
														getTranslation(
															targetState()?.transcript(),
															locale.code,
														) || ""
													}
													onChange={(val) => {
														updateTranslation(targetAction()?.setTranscript, {
															localeCode: locale.code,
															value: val,
														});
													}}
													name={`transcript-${locale.code}`}
													label={T()("common.transcript")}
													description={T()("media.transcript.description")}
													errors={getErrorObject(transcriptError(index()))}
													rows={6}
													resize
												/>
											</Show>
										</Show>
									)}
								</For>
							</Show>
							<Show when={activeTab() === "poster" && showPosterInput()}>
								<Show when={showPosterAltInput()}>
									<For each={editableLocales()}>
										{(locale, index) => (
											<Show when={locale.code === (contentLocale() ?? null)}>
												<Textarea
													id={`poster-alt-${locale.code}`}
													value={getTranslation(posterAlt(), locale.code) || ""}
													onChange={(val) => {
														updateTranslation(setPosterAlt, {
															localeCode: locale.code,
															value: val,
														});
													}}
													name={`poster-alt-${locale.code}`}
													label={T()("media.poster.alt")}
													errors={getErrorObject(posterAltError(index()))}
													rows={3}
													labelEnd={<PosterAltGenerationButton />}
												/>
											</Show>
										)}
									</For>
								</Show>
							</Show>
							<Show when={originFile()} keyed>
								{(file) => (
									<Select
										id="media-origin"
										name="origin"
										label={T()("common.origin")}
										value={file.getOrigin()}
										options={mediaOriginOptions()}
										onChange={file.setOrigin}
										disabled={file.originLocked() || saving()}
										description={
											file.originLocked()
												? T()("media.origin.locked")
												: undefined
										}
										errors={getBodyError(
											"origin",
											file === OwnedFile ? ownedErrors() : mutateErrors(),
										)}
									/>
								)}
							</Show>
							<Show when={activeTab() === "access" && showAccessTab()}>
								<Show when={props.allowOwned && panelMode() === "create"}>
									<RadioCards
										id="owned"
										name="owned"
										value={createMedia.state.owned() ? "personal" : "library"}
										onChange={(value) =>
											createMedia.setOwned(value === "personal")
										}
										label={T()("media.ownership")}
										options={[
											{
												value: "library",
												label: T()("media.ownership.library"),
												description: T()("media.ownership.library.description"),
											},
											{
												value: "personal",
												label: T()("media.ownership.personal"),
												description: T()("media.ownership.owned.description"),
											},
										]}
									/>
								</Show>
								<Show when={isLibraryMedia()}>
									<Select
										id="media-folder"
										value={targetState()?.folderId() ?? undefined}
										onChange={(val) => {
											const id =
												typeof val === "string"
													? Number.parseInt(val, 10)
													: val;
											targetAction()?.setFolderId(id);
										}}
										name="media-folder"
										options={folderOptions()}
										label={T()("common.folder")}
										required={false}
										errors={getBodyError("folderId", mutateErrors())}
									/>
									<MediaLinkAccess
										id="public"
										value={targetState()?.public() ?? true}
										onChange={(value) => targetAction()?.setPublic(value)}
										errors={getBodyError("public", mutateErrors())}
									/>
								</Show>
							</Show>
							<Show when={activeTab() === "meta" && props.id !== undefined}>
								<DetailsList
									layout="columns"
									items={[
										{
											label: T()("common.file.size"),
											value: fileSizeMeta(),
										},
										{
											label: T()("common.dimensions"),
											value: mediaDimensions(),
											show: mediaDimensions() !== null,
										},
										{
											label: T()("common.duration"),
											value: mediaDuration(),
											show: mediaDuration() !== null,
										},
										{
											label: T()("common.average.color"),
											value: storedImageMeta()?.averageColor,
											show: Boolean(storedImageMeta()?.averageColor),
										},
										{
											label: T()("common.focal.point"),
											value: mediaFocalPoint(),
											show: mediaFocalPoint() !== null,
										},
										{
											label: T()("common.extension"),
											value: extensionMeta(),
										},
										{
											label: T()("common.mime.type"),
											value: media.data?.data.meta.mimeType,
										},
										{
											label: T()("common.created.at"),
											value: dateHelpers.formatDate(media.data?.data.createdAt),
										},
										{
											label: T()("common.updated.at"),
											value: dateHelpers.formatDate(media.data?.data.updatedAt),
										},
									]}
								/>
							</Show>
						</Drawer.Body>
						<Drawer.Footer error={mutateErrors()?.message}>
							<Drawer.Actions>
								<Button
									size="md"
									variant="outline"
									onClick={() => props.state.setOpen(false)}
								>
									{T()("common.close")}
								</Button>
								<Button
									type="submit"
									variant="primary"
									size="md"
									loading={mutateIsLoading()}
									disabled={mutateIsDisabled()}
								>
									{panelContent().submit}
								</Button>
							</Drawer.Actions>
						</Drawer.Footer>
					</Drawer.Form>
				</HdrPreviewContext>
			)}
		</Drawer.Root>
	);
};

export default CreateUpdateMediaDrawer;
