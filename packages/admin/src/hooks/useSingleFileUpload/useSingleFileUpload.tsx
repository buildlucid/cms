import { Dynamic } from "@solidjs/web";
import type { MediaCropState } from "@types";
import { createMemo, createSignal } from "solid-js";
import CompactImageUpload, {
	type CompactImageUploadOptions,
} from "@/components/CompactImageUpload/CompactImageUpload";
import type { FocalPoint } from "@/components/FocalPointEditorModal/FocalPointEditorModal";
import ImageCropEditorModal from "@/components/ImageCropEditorModal/ImageCropEditorModal";
import type {
	SingleFileUploadImageCrop,
	SingleFileUploadMediaGeneration,
	SingleFileUploadProps,
} from "@/components/SingleFileUpload/SingleFileUpload";
import { SingleFileUpload } from "@/components/SingleFileUpload/SingleFileUpload";
import useMediaGeneration from "@/hooks/useMediaGeneration/useMediaGeneration";
import type {
	AiImageSource,
	MediaGenerationFileMeta,
	MediaGenerationTarget,
} from "@/store/aiModalsStore/aiModalsStore";
import T from "@/translations";
import { getBodyError } from "@/utils/error-helpers";
import { createFilePreviewUrl } from "@/utils/file-preview";
import helpers from "@/utils/helpers";
import {
	type ImageCropProvenance,
	type ImageCropSource,
	isSupportedCropMimeType,
} from "@/utils/image-crop";
import { acceptedGenerationTypes } from "@/utils/media-generation";
import {
	getImageMeta as getFileImageMeta,
	type ImageMeta,
} from "@/utils/media-meta";
import type {
	FileProvenance,
	FileSnapshot,
	UseSingleFileUploadProps,
} from "./types";

const useSingleFileUpload = (data: UseSingleFileUploadProps) => {
	// ----------------------------------------
	// State
	const [getFile, setGetFile] = createSignal<File | null>(null);
	const [getCropFile, setCropFile] = createSignal<File | null>(null);
	const [getCropState, setCropState] = createSignal<MediaCropState | undefined>(
		data.currentFile?.crop,
	);
	const [getCropRemoved, setCropRemoved] = createSignal(false);
	const [getRemovedCurrent, setGetRemovedCurrent] =
		createSignal<boolean>(false);
	const [getCurrentFile, setCurrentFile] = createSignal<
		SingleFileUploadProps["preview"]
	>(data.currentFile);
	const [getFocalPoint, setFocalPoint] = createSignal<FocalPoint | null>(
		data.currentFile?.focalPoint ?? null,
	);
	const [getFileProvenance, setFileProvenance] = createSignal<
		FileProvenance | undefined
	>();
	const [getCropHistory, setCropHistory] = createSignal<FileSnapshot[]>([]);
	const [cropEditorOpen, setCropEditorOpen] = createSignal(false);
	const [cropEditorSource, setCropEditorSource] =
		createSignal<ImageCropSource | null>(null);
	const mediaGeneration = useMediaGeneration();
	const mediaGenerationTargetId = mediaGeneration.getTargetId();

	// ----------------------------------------
	// Functions
	//* Replacements start with their own origin. Cropping keeps the source file's origin.
	const getOrigin = () =>
		getFileProvenance()?.origin ??
		(getFile() ? "human" : (getCurrentFile()?.origin ?? "human"));
	const originLocked = () =>
		getFile()
			? getFileProvenance()?.aiGenerationRequestId !== undefined
			: getCurrentFile()?.originLocked === true;
	const setOrigin = (origin: FileProvenance["origin"] | undefined) => {
		if (!origin || originLocked()) return;
		setFileProvenance(
			!getFile() && origin === getCurrentFile()?.origin
				? undefined
				: { origin },
		);
	};
	const imageGenerationSource = (): AiImageSource | null => {
		const file = getFile();
		if (file && helpers.getMediaType(file.type) === "image") {
			return {
				file,
				filename: file.name,
			};
		}

		const currentFile = getCurrentFile();
		if (
			getRemovedCurrent() !== true &&
			currentFile?.type === "image" &&
			(currentFile.focalPointUrl || currentFile.url)
		) {
			return {
				url: currentFile.focalPointUrl ?? currentFile.url,
				filename: currentFile.name,
			};
		}

		return null;
	};

	// ----------------------------------------
	// Functions
	const accept = () =>
		typeof data.accept === "function" ? data.accept() : data.accept;
	const mediaGenerationTarget: MediaGenerationTarget = {
		types: () =>
			data.mediaGeneration?.types?.() ?? acceptedGenerationTypes(accept()),
		image: () =>
			imageGenerationSource() ?? data.mediaGeneration?.initialImage?.() ?? null,
		setFile: (file, meta) => setGeneratedFile(file, meta),
		disabled: () =>
			data.disabled === true || data.mediaGeneration?.disabled?.() === true,
	};
	const mediaGenerationAction = ():
		| SingleFileUploadMediaGeneration
		| undefined => {
		if (
			data.mediaGeneration === undefined ||
			data.mediaGeneration.enabled?.() === false ||
			!mediaGeneration.isOffered(mediaGenerationTarget)
		) {
			return undefined;
		}

		return {
			state: {
				label: mediaGeneration.getLabel(mediaGenerationTarget),
				loading: mediaGeneration.isTargetLoading(mediaGenerationTargetId),
				disabled: mediaGeneration.isDisabled(mediaGenerationTarget),
				disabledClickable: mediaGeneration.accessState(mediaGenerationTarget)
					.disabled,
				tooltip: mediaGeneration.getTooltip(mediaGenerationTarget),
			},
			callbacks: {
				open: () =>
					mediaGeneration.open(mediaGenerationTarget, mediaGenerationTargetId),
			},
		};
	};

	const imageCropSource = createMemo<ImageCropSource | null>(() => {
		const file = getFile();
		if (file) {
			if (
				helpers.getMediaType(file.type) !== "image" ||
				!isSupportedCropMimeType(file.type)
			) {
				return null;
			}

			return {
				file,
				name: file.name,
				mimeType: file.type,
				provenance: getFileProvenance() ?? { origin: "human" },
				crop: getCropState(),
			};
		}

		const currentFile = getCurrentFile();
		if (
			getRemovedCurrent() === true ||
			currentFile?.type !== "image" ||
			!isSupportedCropMimeType(currentFile.mimeType)
		) {
			return null;
		}

		const url = currentFile.originalUrl ?? currentFile.url;
		if (!url) return null;

		return {
			url,
			name: currentFile.name ?? "image",
			mimeType: currentFile.mimeType,
			provenance: { origin: getOrigin() },
			crop: getCropRemoved() ? undefined : getCropState(),
		};
	});
	const imageCropEnabled = () => {
		return data.imageCrop !== undefined && (data.imageCrop.enabled?.() ?? true);
	};
	const imageCrop = (): SingleFileUploadImageCrop | undefined => {
		if (!imageCropEnabled()) return undefined;

		const source = imageCropSource();
		if (!source) return undefined;

		return {
			state: {
				disabled:
					data.disabled === true || data.imageCrop?.disabled?.() === true,
				tooltip: T()("media.crop.action"),
				hasCrop:
					getCropFile() !== null ||
					(getFile() === null &&
						!getCropRemoved() &&
						getCurrentFile()?.crop !== undefined),
			},
			callbacks: {
				open: () => {
					setCropEditorSource(source);
					setCropEditorOpen(true);
				},
				remove: () => {
					setCropFile(null);
					setCropState(undefined);
					setCropRemoved(true);
					setFocalPoint(getCurrentFile()?.originalFocalPoint ?? null);
				},
			},
		};
	};
	const resetPendingChange = () => {
		const cropHistory = getCropHistory();
		const previousCropState = cropHistory[cropHistory.length - 1];
		if (previousCropState) {
			setCropHistory(cropHistory.slice(0, -1));
			setCropFile(previousCropState.cropFile);
			setCropState(previousCropState.cropState);
			setCropRemoved(previousCropState.cropRemoved);
			setGetRemovedCurrent(previousCropState.removedCurrent);
			setFocalPoint(previousCropState.focalPoint);
			return;
		}

		if (getFile()) setFileProvenance(undefined);
		setGetFile(null);
		setCropFile(null);
		setCropState(getCurrentFile()?.crop);
		setCropRemoved(false);
		setGetRemovedCurrent(false);
		setFocalPoint(getCurrentFile()?.focalPoint ?? null);
	};
	const pendingChange = createMemo<SingleFileUploadProps["pendingChange"]>(
		() => {
			if (!getFile() && !getCropFile() && !getCropRemoved()) return undefined;

			return {
				reset: resetPendingChange,
			};
		},
	);
	const getPreview = createMemo<SingleFileUploadProps["preview"]>(() => {
		const file = getCropFile() ?? getFile();
		if (file) {
			return {
				name: file.name,
				url: createFilePreviewUrl(file),
				type: helpers.getMediaType(file.type),
				status: "ready",
			};
		}
		if (getRemovedCurrent()) return;
		const currentFile = getCurrentFile();
		if (!currentFile || !getCropRemoved() || !currentFile.originalUrl) {
			return currentFile;
		}

		return {
			...currentFile,
			url: currentFile.originalPreviewUrl ?? currentFile.originalUrl,
			fullUrl: currentFile.originalUrl,
			focalPointUrl:
				currentFile.originalFocalPointUrl ?? currentFile.originalUrl,
			focalPoint: currentFile.originalFocalPoint,
			crop: undefined,
			//* Clear the crop's HDR URL when restoring the original.
			hdrUrl: undefined,
		};
	});

	// ----------------------------------------
	const getMimeType = (): string | undefined => {
		return getFile()?.type;
	};
	const getFileName = (): string | undefined => {
		return getFile()?.name;
	};
	const getImageMeta = async (): Promise<ImageMeta | null> => {
		const file = getFile();
		if (!file) return null;
		return getFileImageMeta(file);
	};
	const getCropImageMeta = async (): Promise<ImageMeta | null> => {
		const file = getCropFile();
		if (!file) return null;
		return getFileImageMeta(file);
	};
	const setFile = (file: File | null) => {
		setGetFile(file);
		setCropFile(null);
		setCropState(undefined);
		setCropRemoved(false);
		setFileProvenance(undefined);
		setCropHistory([]);
	};
	const setGeneratedFile = async (
		file: File,
		provenance?: MediaGenerationFileMeta,
	) => {
		setGetFile(file);
		setCropFile(null);
		setCropState(undefined);
		setCropRemoved(false);
		setGetRemovedCurrent(false);
		setFocalPoint(null);
		setFileProvenance(provenance);
		setCropHistory([]);
		await data.mediaGeneration?.onSetFile?.(file, provenance);
	};
	const applyCrop = async (
		file: File,
		provenance: ImageCropProvenance,
		state: MediaCropState,
	) => {
		setCropHistory((history) => [
			...history,
			{
				cropFile: getCropFile(),
				cropState: getCropState(),
				cropRemoved: getCropRemoved(),
				removedCurrent: getRemovedCurrent(),
				focalPoint: getFocalPoint(),
			},
		]);
		setCropFile(file);
		setCropState(state);
		setCropRemoved(false);
		setGetRemovedCurrent(false);
		setFocalPoint(null);
		await data.imageCrop?.onSetFile?.(file, provenance, state);
		return undefined;
	};

	// ----------------------------------------
	// Render
	return {
		getFile,
		setGetFile: setFile,
		getCropFile,
		getCropState,
		getCropRemoved,
		getFileProvenance,
		getOrigin,
		originLocked,
		setOrigin,
		getRemovedCurrent,
		setGetRemovedCurrent,
		getCurrentFile,
		getPreview,
		setCurrentFile: (file: SingleFileUploadProps["preview"]) => {
			setCurrentFile(file);
			setFocalPoint(file?.focalPoint ?? null);
			setCropFile(null);
			setCropState(file?.crop);
			setCropRemoved(false);
			setFileProvenance(undefined);
			setCropHistory([]);
		},
		//* Refresh stored metadata while preserving pending edits.
		updateCurrentFile: (
			changes: Partial<NonNullable<SingleFileUploadProps["preview"]>>,
		) => {
			setCurrentFile((file) => (file ? { ...file, ...changes } : file));
		},
		getFocalPoint,
		setFocalPoint,
		getMimeType,
		getFileName,
		getImageMeta,
		getCropImageMeta,
		getPendingCrop: async () => {
			const file = getCropFile();
			const state = getCropState();
			if (!file || !state) return getCropRemoved() ? null : undefined;
			return {
				file,
				state,
				imageMeta: await getFileImageMeta(file),
				focalPoint: getFocalPoint(),
			};
		},
		getImageCrop: imageCrop,
		openMediaGeneration: () => {
			mediaGenerationAction()?.callbacks.open();
		},
		reset: () => {
			setGetFile(null);
			setCropFile(null);
			setCropState(data.currentFile?.crop);
			setCropRemoved(false);
			setFileProvenance(undefined);
			setCropHistory([]);
			setGetRemovedCurrent(false);
			setCurrentFile(data.currentFile);
			setFocalPoint(data.currentFile?.focalPoint ?? null);
			setCropEditorOpen(false);
			setCropEditorSource(null);
		},
		RenderImageCropEditor: () => (
			<ImageCropEditorModal
				state={{
					open: cropEditorOpen(),
					setOpen: setCropEditorOpen,
				}}
				source={cropEditorSource()}
				onApply={applyCrop}
			/>
		),
		Render: (props: { compact?: CompactImageUploadOptions }) => (
			<>
				<ImageCropEditorModal
					state={{
						open: cropEditorOpen(),
						setOpen: setCropEditorOpen,
					}}
					source={cropEditorSource()}
					onApply={applyCrop}
				/>
				<Dynamic
					component={props.compact ? CompactImageUpload : SingleFileUpload}
					{...props.compact}
					state={{
						value: getCropFile() ?? getFile(),
						setValue: (file) => {
							setFile(file);
							if (!file) setCropState(getCurrentFile()?.crop);
							setFocalPoint(
								file ? null : (getCurrentFile()?.focalPoint ?? null),
							);
						},
						hasCurrent: getCurrentFile() !== undefined,
						setRemovedCurrent: setGetRemovedCurrent,
					}}
					preview={getPreview()}
					focalPoint={{
						value: getFocalPoint(),
						setValue: setFocalPoint,
					}}
					disableRemoveCurrent={data.disableRemoveCurrent}
					id={data.id}
					name={data.name}
					copy={data.copy}
					accept={accept()}
					required={data.required}
					disabled={data.disabled}
					progress={data.progress?.()}
					errors={
						data.errors ? getBodyError(data.name, data.errors) : undefined
					}
					mediaGeneration={mediaGenerationAction()}
					imageCrop={imageCrop()}
					pendingChange={pendingChange()}
				/>
			</>
		),
	};
};

export default useSingleFileUpload;
