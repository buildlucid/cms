import type { JSX } from "@solidjs/web";
import classNames from "classnames";
import {
	TbOutlineCrop,
	TbOutlinePhoto,
	TbOutlineUpload,
	TbOutlineWand,
} from "solid-icons/tb";
import { type Component, createMemo, createSignal, Show } from "solid-js";
import Button from "@/components/Button/Button";
import { FormErrorMessage } from "@/components/FormErrorMessage/FormErrorMessage";
import { FormLabel } from "@/components/FormLabel/FormLabel";
import ProgressBar from "@/components/ProgressBar/ProgressBar";
import type { SingleFileUploadProps } from "@/components/SingleFileUpload/SingleFileUpload";
import useFilePreviewOptions from "@/components/SingleFileUpload/useFilePreviewOptions";
import T from "@/translations";
import { fileMatchesAccept } from "@/utils/file-preview";

export interface CompactImageUploadOptions {
	emptyLabel?: string;
	details?: string;
	emptyAction?: JSX.Element;
}

const CompactImageUpload: Component<
	SingleFileUploadProps & CompactImageUploadOptions
> = (props) => {
	// ----------------------------------------
	// State & Refs
	const [dragOver, setDragOver] = createSignal(false);
	let inputRef: HTMLInputElement | undefined;
	let thumbnail: HTMLButtonElement | undefined;

	// ----------------------------------------
	// Memos
	const state = createMemo<"new" | "current" | "empty">(() => {
		if (props.state.value) return "new";
		if (props.preview) return "current";
		return "empty";
	});
	const { isReady, hdrUrl, showHdr, Menu } = useFilePreviewOptions(() => ({
		file: props.preview,
		focalPoint: props.focalPoint,
		mediaGeneration: props.mediaGeneration,
		imageCrop: props.imageCrop,
		pendingChange:
			props.state.hasCurrent || props.imageCrop?.state.hasCrop
				? props.pendingChange
				: undefined,
		clearFile:
			state() === "current" && props.disableRemoveCurrent
				? undefined
				: () => resetFile(true),
	}));
	const fileName = () =>
		props.preview?.name ?? props.emptyLabel ?? T()("media.image.compact.empty");
	const fileStatus = createMemo(() => {
		if (!isReady()) {
			return props.preview?.status === "processing"
				? T()("media.status.processing.description")
				: T()("media.status.failed.description");
		}
		if (state() === "empty") {
			return props.state.hasCurrent
				? T()("media.file.blank.removes.file.help")
				: T()("media.image.compact.help");
		}
		if (state() === "current") {
			return props.details ?? T()("media.image.compact.current");
		}
		return [T()("media.image.compact.pending"), props.details]
			.filter(Boolean)
			.join(" · ");
	});

	// ----------------------------------------
	// Functions
	const openFileBrowser = () => {
		if (!props.disabled) inputRef?.click();
	};
	const selectFile = (file: File) => {
		if (props.disabled || !fileMatchesAccept(file, props.accept ?? "image/*")) {
			return;
		}
		props.state.setValue(file);
		props.state.setRemovedCurrent(false);
	};
	const resetFile = (removeCurrent: boolean) => {
		props.state.setValue(null);
		props.state.setRemovedCurrent(removeCurrent);
		// Both the menu and the undo button disappear after their action.
		thumbnail?.focus({ preventScroll: true });
	};

	// ----------------------------------------
	// Render
	return (
		<div class="@container/upload w-full">
			<FormLabel
				id={props.id}
				label={props.copy?.label}
				required={props.required}
				theme="basic"
			/>
			<input
				ref={inputRef}
				id={props.id}
				name={props.name}
				type="file"
				tabindex={-1}
				accept={props.accept ?? "image/*"}
				class="hidden"
				disabled={props.disabled}
				onChange={(event) => {
					const file = event.currentTarget.files?.[0];
					if (file) selectFile(file);
					event.currentTarget.value = "";
				}}
			/>
			<div
				class={classNames(
					"relative grid grid-cols-[auto_minmax(0,1fr)] gap-3 overflow-hidden rounded-lg border border-border bg-card p-3 transition-colors",
					{
						"border-primary bg-primary-low": dragOver(),
						"opacity-60": props.disabled,
					},
				)}
				onDragOver={(event) => {
					if (props.disabled) return;
					event.preventDefault();
					setDragOver(true);
				}}
				onDragLeave={(event) => {
					event.preventDefault();
					setDragOver(false);
				}}
				onDrop={(event) => {
					event.preventDefault();
					setDragOver(false);
					const file = event.dataTransfer?.files[0];
					if (file) selectFile(file);
				}}
			>
				<button
					ref={thumbnail}
					type="button"
					class={classNames(
						"grid w-14 place-items-center overflow-hidden rounded-lg border bg-background focus-ring @md/upload:row-span-2 @md/upload:w-20",
						{
							"border-border": state() !== "empty",
							"rectangle-background": state() !== "empty",
							"border-dashed border-control hover:border-primary":
								state() === "empty",
						},
					)}
					onClick={openFileBrowser}
					disabled={props.disabled}
					aria-label={
						state() === "empty"
							? T()("media.file.choose")
							: T()("media.file.replace")
					}
				>
					<Show
						when={isReady() && (hdrUrl() ?? props.preview?.url)}
						fallback={
							<span class="flex flex-col items-center gap-1.5 text-muted">
								<TbOutlinePhoto class="size-4 @md/upload:size-5" />
								<TbOutlineUpload class="size-3 @max-md/upload:hidden" />
							</span>
						}
					>
						{(url) => (
							<img
								src={url()}
								alt=""
								class={classNames(
									"absolute inset-0 z-10 size-full object-contain p-1 @md/upload:p-2",
									{
										"[dynamic-range-limit:standard]":
											hdrUrl() !== undefined && !showHdr(),
									},
								)}
							/>
						)}
					</Show>
				</button>

				<div class="flex min-w-0 items-start justify-between gap-2">
					<div class="min-w-0">
						<p class="line-clamp-2 wrap-anywhere text-sm font-medium text-subtitle">
							{fileName()}
						</p>
						<p class="mt-0.5 text-xs text-pretty">{fileStatus()}</p>
					</div>
					<Show when={state() === "empty" && props.state.hasCurrent}>
						<Button
							variant="ghost"
							size="xs"
							onClick={() => resetFile(false)}
							tooltip={T()("media.file.back.to.current")}
							disabled={props.disabled}
						>
							{T()("common.undo")}
						</Button>
					</Show>
				</div>
				<div class="col-span-full flex flex-wrap items-center gap-1.5 @md/upload:col-span-1">
					<Button
						type="button"
						variant="outline"
						size="xs"
						onClick={openFileBrowser}
						disabled={props.disabled}
					>
						<TbOutlineUpload class="size-3 @max-md/upload:hidden" />
						{state() === "empty"
							? T()("media.file.choose")
							: T()("media.file.replace")}
					</Button>
					<Show when={state() === "empty"}>{props.emptyAction}</Show>
					<Show when={isReady() && props.preview && props.imageCrop}>
						{(crop) => (
							<Button
								variant="outline"
								size="xs"
								onClick={() => crop().callbacks.open()}
								disabled={props.disabled || crop().state.disabled}
							>
								<TbOutlineCrop class="size-3 @max-md/upload:hidden" />
								{T()("media.crop.action")}
							</Button>
						)}
					</Show>
					<Show when={state() === "empty" && props.mediaGeneration}>
						{(generation) => (
							<Button
								variant="outline"
								size="xs"
								disabled={
									props.disabled ||
									(generation().state.disabled &&
										!generation().state.disabledClickable)
								}
								aria-disabled={generation().state.disabled ? "true" : undefined}
								tooltip={generation().state.tooltip}
								loading={generation().state.loading}
								onClick={() => generation().callbacks.open()}
							>
								<TbOutlineWand class="size-3 @max-md/upload:hidden" />
								{T()("common.generate")}
							</Button>
						)}
					</Show>
					<Show when={props.preview && !props.disabled}>
						<Menu
							size="xs"
							variant="outline"
							aria-label={T()("common.actions.options.for", {
								name: fileName(),
							})}
						/>
					</Show>
				</div>

				<Show when={props.progress?.active}>
					<div class="absolute inset-x-0 bottom-0">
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
			<FormErrorMessage id={props.id} errors={props.errors} />
		</div>
	);
};

export default CompactImageUpload;
