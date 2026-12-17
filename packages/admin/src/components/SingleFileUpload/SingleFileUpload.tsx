import type {
	ErrorResult,
	Media,
	MediaCropState,
	MediaVideoSource,
} from "@types";
import classNames from "classnames";
import { TbOutlineFile, TbOutlineRotate, TbOutlineWand } from "solid-icons/tb";
import {
	type Component,
	createEffect,
	createMemo,
	createSignal,
	For,
	Match,
	Show,
	Switch,
} from "solid-js";
import ActionIcon, {
	type ActionIconName,
} from "@/components/ActionIcon/ActionIcon";
import AudioPill from "@/components/AudioPill/AudioPill";
import Button from "@/components/Button/Button";
import { FieldFeedback } from "@/components/FieldFeedback/FieldFeedback";
import type { FocalPoint } from "@/components/FocalPointEditorModal/FocalPointEditorModal";
import { FormLabel } from "@/components/FormLabel/FormLabel";
import MediaStatusPreview from "@/components/MediaStatusPreview/MediaStatusPreview";
import ProgressBar from "@/components/ProgressBar/ProgressBar";
import UploadPrompt from "@/components/UploadPrompt/UploadPrompt";
import VideoPlayer from "@/components/VideoPlayer/VideoPlayer";
import { useMediaQuery } from "@/hooks/useMediaQuery/useMediaQuery";
import T from "@/translations";
import { fileMatchesAccept } from "@/utils/file-preview";
import useFilePreviewOptions from "./useFilePreviewOptions";

export type SingleFileUploadMediaGeneration = {
	state: {
		/** Names the media type it generates, eg. "Generate image". */
		label: string;
		loading: boolean;
		disabled: boolean;
		disabledClickable: boolean;
		tooltip: string;
	};
	callbacks: {
		open: () => void;
	};
};

export type SingleFileUploadImageCrop = {
	state: {
		disabled: boolean;
		tooltip: string;
		hasCrop: boolean;
	};
	callbacks: {
		open: () => void;
		remove: () => void;
	};
};

export interface SingleFileUploadProps {
	id: string;

	state: {
		value: File | null;
		setValue: (_value: File | null) => void;
		hasCurrent: boolean;
		setRemovedCurrent: (_value: boolean) => void;
	};
	preview?: {
		status?: Media["status"];
		type: Media["type"];
		url: string;
		/** The full-size file to open from the preview menu. */
		fullUrl?: string;
		sources?: MediaVideoSource[];
		focalPointUrl?: string;
		originalUrl?: string;
		originalPreviewUrl?: string;
		originalFocalPointUrl?: string;
		/** URL for the full-range preview on supported displays. */
		hdrUrl?: string;
		name: string;
		mimeType?: string | null;
		origin?: Media["origin"];
		originLocked?: boolean;
		width?: number | null;
		height?: number | null;
		focalPoint?: FocalPoint | null;
		originalFocalPoint?: FocalPoint | null;
		crop?: MediaCropState;
	};
	focalPoint?: {
		value: FocalPoint | null;
		setValue: (_value: FocalPoint | null) => void;
	};
	disableRemoveCurrent?: boolean;

	name: string;
	copy?: {
		label?: string;
		describedBy?: string;
	};
	accept?: string;
	required?: boolean;
	disabled?: boolean;
	progress?: {
		active: boolean;
		value: number;
	};
	errors?: ErrorResult;
	localized?: boolean;
	altLocaleError?: boolean;
	mediaGeneration?: SingleFileUploadMediaGeneration;
	imageCrop?: SingleFileUploadImageCrop;
	pendingChange?: {
		reset: () => void;
	};
}

export const SingleFileUpload: Component<SingleFileUploadProps> = (props) => {
	// ------------------------------------
	// State
	const [getDragOver, setDragOver] = createSignal<boolean>(false);

	// ------------------------------------
	// Refs
	let inputRef: HTMLInputElement | undefined;

	// ------------------------------------
	// Functions
	const clearFile = () => {
		props.state.setValue(null);
		props.state.setRemovedCurrent(true);
	};
	const undoToCurrentFile = () => {
		props.state.setValue(null);
		props.state.setRemovedCurrent(false);
	};
	const openFileBrowser = () => {
		if (!props.disabled) inputRef?.click();
	};
	const selectFile = (file: File) => {
		if (props.disabled || !fileMatchesAccept(file, props.accept)) return;

		props.state.setValue(file);
		props.state.setRemovedCurrent(false);
	};

	// ------------------------------------
	// Render
	return (
		<div class={"w-full"}>
			<FormLabel
				id={props.id}
				label={props.copy?.label}
				description={props.copy?.describedBy}
				required={props.required}
				altLocaleError={props.altLocaleError}
				localized={props.localized}
				theme="basic"
			/>
			<input
				ref={inputRef}
				type="file"
				tabindex={-1}
				name={props.name}
				id={props.id}
				accept={props.accept}
				class="hidden"
				disabled={props.disabled}
				onChange={(event) => {
					const file = event.currentTarget.files?.[0];
					if (file) selectFile(file);
					event.currentTarget.value = "";
				}}
			/>
			<div
				class={classNames("w-full rounded-lg border overflow-hidden", {
					"border-border": props.preview && !getDragOver(),
					"border-dashed border-control": !props.preview && !getDragOver(),
					"border-primary bg-primary-low": getDragOver(),
				})}
				onDragOver={(e) => {
					e.preventDefault();
					if (!props.disabled) setDragOver(true);
				}}
				onDrop={(e) => {
					e.preventDefault();
					if (e.dataTransfer?.files.length) {
						selectFile(e.dataTransfer.files[0]);
					}
					setDragOver(false);
				}}
				onDragLeave={(e) => {
					e.preventDefault();
					setDragOver(false);
				}}
			>
				<Show
					when={props.preview}
					fallback={
						<div class="flex min-h-44 flex-col items-center justify-center gap-3 p-4 text-center md:min-h-56">
							<UploadPrompt
								onChoose={openFileBrowser}
								disabled={props.disabled}
							/>
							<Show when={props.state.hasCurrent}>
								<Show when={!props.disableRemoveCurrent}>
									<p class="text-ui text-muted">
										{T()("media.file.blank.removes.file.help")}
									</p>
								</Show>
								<Button
									variant="ghost"
									size="sm"
									disabled={props.disabled}
									onClick={undoToCurrentFile}
								>
									<TbOutlineRotate size={14} aria-hidden="true" />
									{T()("media.file.back.to.current")}
								</Button>
							</Show>
						</div>
					}
				>
					{(data) => (
						<FilePreviewScreen
							data={data()}
							progress={props.progress}
							focalPoint={props.focalPoint}
							pendingChange={props.pendingChange}
							actions={{
								clearFile:
									!props.state.value && props.disableRemoveCurrent
										? undefined
										: clearFile,
								uploadFile: openFileBrowser,
								mediaGeneration: props.mediaGeneration,
								imageCrop: props.imageCrop,
							}}
						/>
					)}
				</Show>
			</div>
			<Show when={!props.preview && props.mediaGeneration}>
				{(mediaGeneration) => (
					<Button
						variant="outline"
						size="sm"
						class="mt-2 w-full"
						disabled={
							props.disabled ||
							(mediaGeneration().state.disabled &&
								!mediaGeneration().state.disabledClickable)
						}
						aria-disabled={
							mediaGeneration().state.disabled ? "true" : undefined
						}
						tooltip={mediaGeneration().state.tooltip}
						loading={mediaGeneration().state.loading}
						onClick={() => mediaGeneration().callbacks.open()}
					>
						<TbOutlineWand size={14} aria-hidden="true" />
						{mediaGeneration().state.label}
					</Button>
				)}
			</Show>
			<FieldFeedback
				id={props.id}
				describedBy={props.copy?.describedBy}
				errors={props.errors}
			/>
		</div>
	);
};

interface FilePreviewScreenProps extends Pick<
	SingleFileUploadProps,
	"progress" | "focalPoint" | "pendingChange"
> {
	data: NonNullable<SingleFileUploadProps["preview"]>;
	actions: {
		clearFile?: () => void;
		uploadFile: () => void;
		mediaGeneration?: SingleFileUploadMediaGeneration;
		imageCrop?: SingleFileUploadImageCrop;
	};
}

const FilePreviewScreen: Component<FilePreviewScreenProps> = (props) => {
	// ------------------------------------
	// State
	const [renderNativeMedia, setRenderNativeMedia] = createSignal(false);
	const narrow = useMediaQuery("(width < 40rem)");
	// Keep the image toolbar on one row when switching between Details and Dark mode.
	const compact = () => narrow() && props.data.type === "image";
	const { isReady, hdrUrl, showHdr, Menu } = useFilePreviewOptions(() => ({
		file: props.data,
		focalPoint: props.focalPoint,
		clearFile: props.actions.clearFile,
		pendingChange: compact() ? props.pendingChange : undefined,
		imageCrop: compact() ? props.actions.imageCrop : undefined,
		mediaGeneration: compact() ? props.actions.mediaGeneration : undefined,
	}));

	// ------------------------------------
	// Memos
	const quickActions = createMemo(() => {
		const mediaGeneration = compact()
			? undefined
			: props.actions.mediaGeneration;
		const actions: PreviewQuickAction[] = [
			{
				label: T()("media.file.pending.reset"),
				icon: "restore",
				show: !compact() && props.pendingChange !== undefined,
				onClick: () => props.pendingChange?.reset(),
			},
			{
				label: T()("media.crop.action"),
				icon: "crop",
				show: isReady() && props.actions.imageCrop !== undefined,
				disabled: props.actions.imageCrop?.state.disabled,
				onClick: () => props.actions.imageCrop?.callbacks.open(),
			},
			{
				label: T()("media.crop.remove"),
				icon: "trash",
				show:
					!compact() &&
					isReady() &&
					props.actions.imageCrop?.state.hasCrop === true,
				disabled: props.actions.imageCrop?.state.disabled,
				onClick: () => props.actions.imageCrop?.callbacks.remove(),
			},
			...(mediaGeneration && isReady()
				? [
						{
							label: mediaGeneration.state.label,
							icon: "sparkle" as const,
							disabled:
								mediaGeneration.state.disabled &&
								!mediaGeneration.state.disabledClickable,
							loading: mediaGeneration.state.loading,
							onClick: () => mediaGeneration.callbacks.open(),
						},
					]
				: []),
		];
		return actions.filter((action) => action.show !== false);
	});

	// ------------------------------------
	// Effects
	createEffect(
		() => {
			props.data.type;
			props.data.url;
			return isReady();
		},
		(ready) => {
			setRenderNativeMedia(false);
			if (!ready) return;

			let secondFrame: number | undefined;
			const firstFrame = requestAnimationFrame(() => {
				secondFrame = requestAnimationFrame(() => {
					setRenderNativeMedia(true);
				});
			});

			return () => {
				cancelAnimationFrame(firstFrame);
				if (secondFrame !== undefined) cancelAnimationFrame(secondFrame);
			};
		},
	);

	// ------------------------------------
	// Render
	return (
		<div class="@container/preview relative w-full">
			<div class="relative h-48 md:h-64">
				<Show
					when={!isReady()}
					fallback={
						<Switch
							fallback={
								<div class="flex size-full flex-col items-center justify-center bg-input p-4">
									<TbOutlineFile class="size-8 text-icon mb-2" />
									<Show when={props.data.name}>
										<p class="text-center text-ui wrap-anywhere font-medium text-subtitle">
											{props.data.name}
										</p>
									</Show>
								</div>
							}
						>
							<Match when={props.data.type === "image"}>
								<div class="w-full h-full relative z-10 p-4 rectangle-background">
									<img
										src={hdrUrl() ?? props.data.url}
										alt={props.data.name}
										class={classNames(
											"w-full h-full object-contain z-10 relative",
											{
												"[dynamic-range-limit:standard]":
													hdrUrl() !== undefined && !showHdr(),
											},
										)}
									/>
								</div>
							</Match>
							<Match when={props.data.type === "video"}>
								<div class="w-full h-full relative z-10 bg-input rectangle-background">
									<Show when={renderNativeMedia()}>
										<VideoPlayer
											src={props.data.url}
											sources={props.data.sources}
											class="w-full h-full object-contain z-10 relative"
											controls
											preload="auto"
										/>
									</Show>
								</div>
							</Match>
							<Match when={props.data.type === "audio"}>
								<div class="flex size-full items-center justify-center bg-input p-3">
									<Show when={renderNativeMedia()}>
										<AudioPill
											src={props.data.url}
											label={props.data.name}
											class="w-full max-w-96"
										/>
									</Show>
								</div>
							</Match>
						</Switch>
					}
				>
					<MediaStatusPreview status={props.data.status ?? "failed"} />
				</Show>
			</div>
			<div class="flex flex-wrap items-center gap-1.5 border-t border-border bg-card p-2">
				<For each={quickActions()}>
					{(action) => (
						<Button
							variant="outline"
							size="xs"
							class="@max-md/preview:grow"
							disabled={action.disabled}
							loading={action.loading}
							onClick={action.onClick}
						>
							<ActionIcon
								icon={action.icon}
								size={14}
								class="hidden text-icon @md/preview:block"
							/>
							{action.label}
						</Button>
					)}
				</For>
				<div class="ms-auto flex max-w-full items-center gap-1.5 @max-md/preview:grow">
					<Button
						variant="outline"
						size="xs"
						class="@max-md/preview:grow"
						onClick={props.actions.uploadFile}
					>
						<ActionIcon
							icon="upload"
							size={14}
							class="hidden text-icon @md/preview:block"
						/>
						{T()("media.file.replace")}
					</Button>
					<Menu size="xs" />
				</div>
			</div>
			<Show when={props.progress?.active}>
				<div class="absolute inset-x-0 bottom-0 z-20">
					<ProgressBar
						aria-label={T()("common.uploading")}
						value={props.progress?.value ?? 0}
						variant="primary-subtle"
						size="md"
						square
					/>
				</div>
			</Show>
		</div>
	);
};

type PreviewQuickAction = {
	label: string;
	icon: ActionIconName;
	show?: boolean;
	disabled?: boolean;
	loading?: boolean;
	onClick: () => void;
};
