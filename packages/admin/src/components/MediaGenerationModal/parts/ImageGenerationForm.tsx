import type { JSX } from "@solidjs/web";
import type { ErrorResultObj, MediaGenerationModels } from "@types";
import {
	TbOutlinePhoto,
	TbOutlineRotate,
	TbOutlineUpload,
	TbOutlineX,
} from "solid-icons/tb";
import {
	type Component,
	createEffect,
	createMemo,
	createSignal,
	For,
	Show,
	untrack,
} from "solid-js";
import Button from "@/components/Button/Button";
import ErrorMessage from "@/components/ErrorMessage/ErrorMessage";
import { FormLabel } from "@/components/FormLabel/FormLabel";
import Pill from "@/components/Pill/Pill";
import Select from "@/components/Select/Select";
import T from "@/translations";
import { createFilePreviewUrl } from "@/utils/file-preview";
import {
	fitImageOptions,
	type ImageOptions,
	imageGuidanceOptions,
	imageOptionSelects,
	imageSelectOptions,
	type MediaImageGenerationGuidanceKey,
} from "@/utils/media-generation";
import type {
	ImageGenerationValues,
	MediaImageGenerationSource,
} from "../types";
import { normalizeMimeType } from "../utils/generation-helpers";
import PromptField from "./PromptField";

/** Edits image generation settings, showing only options and source images the selected model supports. */
const ImageGenerationForm: Component<{
	model?: MediaGenerationModels["image"];
	source?: MediaImageGenerationSource;
	/** The target's own image, which can be restored after removing the source. */
	initialSource?: MediaImageGenerationSource;
	onSourceChange: (_source?: MediaImageGenerationSource) => void;
	loading: boolean;
	disabled: boolean;
	fieldError: (
		_key: "aspectRatio" | "resolution" | "quality" | "outputFormat",
	) => ErrorResultObj | undefined;
	promptError?: ErrorResultObj;
	/** The model picker, shown beside the send button. */
	modelPicker: JSX.Element;
	/** Called whenever a value changes, so a new request gets a new idempotency key. */
	onChange: () => void;
	onGenerate: (_values: ImageGenerationValues) => void;
}> = (props) => {
	// -----------------------------
	// State & Hooks
	const [prompt, setPrompt] = createSignal("");
	const [guidance, setGuidance] =
		createSignal<MediaImageGenerationGuidanceKey>();
	const [chosenOptions, setChosenOptions] = createSignal<Partial<ImageOptions>>(
		{},
	);
	const [sourceError, setSourceError] = createSignal<string>();
	let sourceSection: HTMLDivElement | undefined;
	let sourceInputRef: HTMLInputElement | undefined;

	// -----------------------------
	// Memos
	const options = createMemo(() =>
		props.model ? fitImageOptions(props.model, chosenOptions()) : undefined,
	);
	const optionSelects = createMemo(() =>
		props.model ? imageOptionSelects(props.model) : [],
	);
	const acceptsSource = createMemo(() => props.model?.sourceImage !== false);
	const sourcePreviewUrl = createMemo(() => {
		const image = props.source?.image;
		if (!image?.file) return image?.url ?? undefined;

		return createFilePreviewUrl(image.file);
	});
	const canGenerate = createMemo(
		() => !props.disabled && prompt().trim().length > 0,
	);

	// -----------------------------
	// Functions
	const chooseOption = (key: keyof ImageOptions, value: string) =>
		setChosenOptions((current) => ({ ...current, [key]: value }));
	const selectSourceFile: JSX.ChangeEventHandler<HTMLInputElement, Event> = (
		event,
	) => {
		const input = event.currentTarget;
		const file = input.files?.[0];
		input.value = "";
		if (!file) return;
		if (!file.type.startsWith("image/")) {
			setSourceError(T()("ai.media.image.generate.source.invalid"));
			return;
		}

		props.onSourceChange({
			id: `upload-source-${Date.now()}`,
			type: "upload",
			label: file.name,
			image: {
				file,
				filename: file.name,
				mimeType: normalizeMimeType(file.type),
			},
		});
	};
	const submit = (event?: SubmitEvent) => {
		event?.preventDefault();
		const current = options();
		if (!canGenerate() || !current) return;

		props.onGenerate({
			...current,
			prompt: prompt().trim(),
			guidance: guidance(),
		});
	};

	// -----------------------------
	// Effects
	createEffect(
		() => {
			prompt();
			guidance();
			options();
			props.source?.id;
		},
		() => {
			untrack(() => props.onChange());
		},
		{ defer: true },
	);
	createEffect(
		() => props.source,
		(source) => {
			setSourceError(undefined);
			//* Selecting a result in the preview can leave the new source above the visible area.
			if (source?.type === "generation") {
				const frame = requestAnimationFrame(() => {
					sourceSection
						?.querySelector("button")
						?.focus({ preventScroll: true });
					sourceSection?.scrollIntoView({
						block: "nearest",
						behavior: "instant",
					});
				});
				return () => cancelAnimationFrame(frame);
			}
		},
		{ defer: true },
	);

	// -----------------------------
	// Render
	return (
		<>
			<Show when={acceptsSource()}>
				<div ref={sourceSection} class="min-w-0 scroll-mt-4">
					<Show when={props.source}>
						<FormLabel
							id="ai-media-generation-source"
							theme="basic"
							label={T()("ai.media.image.generate.source.label")}
						/>
					</Show>
					<input
						id="ai-media-generation-source"
						ref={sourceInputRef}
						type="file"
						tabindex={-1}
						accept="image/*"
						class="hidden"
						onChange={selectSourceFile}
					/>
					<Show
						when={props.source}
						fallback={
							<div class="flex gap-2">
								<Button
									variant="outline"
									size="sm"
									class="flex-1"
									onClick={() => sourceInputRef?.click()}
								>
									<TbOutlineUpload size={14} />
									{T()("ai.media.image.generate.source.add")}
								</Button>
								<Show when={props.initialSource}>
									{(initialSource) => (
										<Button
											variant="ghost"
											size="sm"
											shape="square"
											tooltip={T()("ai.media.image.generate.source.restore")}
											onClick={() => props.onSourceChange(initialSource())}
										>
											<TbOutlineRotate size={14} />
										</Button>
									)}
								</Show>
							</div>
						}
					>
						{(source) => (
							<div class="grid min-w-0 grid-cols-[3rem_minmax(0,1fr)_auto] items-center gap-2 lg:grid-cols-[5rem_minmax(0,1fr)_auto] lg:gap-3 rounded-md border border-border bg-input p-2">
								<div class="rectangle-background flex h-12 min-w-0 lg:h-16 items-center justify-center overflow-hidden rounded-sm border border-border bg-background">
									<Show
										when={sourcePreviewUrl()}
										fallback={
											<TbOutlinePhoto
												class="relative z-10 h-5 w-5 text-icon"
												aria-hidden="true"
											/>
										}
									>
										{(url) => (
											<img
												src={url()}
												alt=""
												class="relative z-10 h-full w-full object-contain"
											/>
										)}
									</Show>
								</div>
								<div class="min-w-0">
									<p class="truncate text-sm font-medium text-title">
										{source().label}
									</p>
									<p class="mt-1 text-xs text-muted">
										{T()(`ai.media.image.generate.source.${source().type}`)}
									</p>
								</div>
								<div class="flex items-center gap-1">
									<Button
										type="button"
										variant="ghost"
										size="xs"
										shape="square"
										tooltip={T()("ai.media.image.generate.source.replace")}
										aria-label={T()("ai.media.image.generate.source.replace")}
										onClick={() => sourceInputRef?.click()}
									>
										<TbOutlineUpload size={14} />
									</Button>
									<Button
										type="button"
										variant="danger-ghost"
										size="xs"
										shape="square"
										tooltip={T()("common.remove")}
										aria-label={T()("common.remove")}
										onClick={() => props.onSourceChange(undefined)}
									>
										<TbOutlineX size={14} />
									</Button>
								</div>
							</div>
						)}
					</Show>
					<ErrorMessage theme="basic" message={sourceError()} class="mt-1.5" />
				</div>
			</Show>
			<div class="grid min-w-0 grid-cols-2 gap-3">
				<Select
					id="ai-media-image-generation-aspect-ratio"
					name="ai-media-image-generation-aspect-ratio"
					value={options()?.aspectRatio}
					onChange={(value) => {
						if (typeof value === "string") chooseOption("aspectRatio", value);
					}}
					options={imageSelectOptions(props.model?.aspectRatios ?? [])}
					label={T()("ai.media.image.generate.aspect.ratio.label")}
					errors={props.fieldError("aspectRatio")}
					disabled={!props.model}
				/>
				<For each={optionSelects()}>
					{(select) => (
						<Select
							id={`ai-media-image-generation-${select.key}`}
							name={`ai-media-image-generation-${select.key}`}
							value={options()?.[select.key] ?? undefined}
							onChange={(value) => {
								if (typeof value === "string") chooseOption(select.key, value);
							}}
							options={select.options}
							label={select.label}
							errors={props.fieldError(select.key)}
						/>
					)}
				</For>
			</div>
			<div class="min-w-0">
				<FormLabel
					id="ai-media-image-generation-guidance"
					group
					label={T()("ai.generation.guidance.label")}
					theme="basic"
				/>
				<div
					role="group"
					aria-labelledby="ai-media-image-generation-guidance-label"
					class="flex min-w-0 flex-wrap gap-2"
				>
					<For each={imageGuidanceOptions}>
						{(option) => {
							const selected = createMemo(() => guidance() === option.key);
							const optionLabel = createMemo(() => T()(option.label));
							const optionInstruction = createMemo(() =>
								T()(option.instruction),
							);

							return (
								<Pill
									as="button"
									variant={selected() ? "primary-subtle" : "outline"}
									tooltip={optionInstruction()}
									aria-pressed={selected() ? "true" : "false"}
									disabled={props.loading}
									onClick={() =>
										setGuidance(selected() ? undefined : option.key)
									}
								>
									{optionLabel()}
								</Pill>
							);
						}}
					</For>
				</div>
			</div>
			<form class="flex min-w-0 flex-col gap-3" onSubmit={submit}>
				<PromptField
					id="ai-media-image-generation-prompt"
					name="ai-media-image-generation-prompt"
					value={prompt()}
					onChange={setPrompt}
					label={T()("ai.generation.direction.label")}
					placeholder={T()("ai.media.image.generate.prompt.placeholder")}
					errors={props.promptError}
					toolbar={props.modelPicker}
					submitDisabled={!canGenerate()}
					onSubmit={submit}
				/>
			</form>
		</>
	);
};

export default ImageGenerationForm;
