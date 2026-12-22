import type { AiGeneratedContent } from "@lucidcms/types";
import type { Locale, MediaTranslation } from "@types";
import { TbOutlineRotate, TbOutlineSend, TbOutlineWand } from "solid-icons/tb";
import {
	type Component,
	createEffect,
	createMemo,
	createSignal,
	For,
	onSettled,
	Show,
	untrack,
} from "solid-js";
import AiGenerationDialog from "@/components/AiGenerationDialog/AiGenerationDialog";
import AiGenerationHistory, {
	type AiGenerationHistoryItem,
} from "@/components/AiGenerationHistory/AiGenerationHistory";
import Button from "@/components/Button/Button";
import { FormLabel } from "@/components/FormLabel/FormLabel";
import Pill from "@/components/Pill/Pill";
import Textarea from "@/components/Textarea/Textarea";
import api from "@/services/api";
import aiModalsStore, {
	type MediaAltGenerationTarget,
} from "@/store/aiModalsStore/aiModalsStore";
import siteStore from "@/store/siteStore/siteStore";
import T from "@/translations";
import {
	generatedContentEntries,
	mediaGenerationValue,
} from "@/utils/ai-generated-content";
import { prepareAiImage } from "@/utils/ai-image";
import { LucidError } from "@/utils/error-handling";
import { createFilePreviewUrl } from "@/utils/file-preview";
import spawnToast from "@/utils/spawn-toast";
import { getDefaultTranslationLocale } from "@/utils/translation-helpers";

const CURRENT_ALT_ID = "current-alt";

type GenerateValues = {
	instructions?: string;
	localeCodes?: Array<string | null>;
};

export type MediaAltGenerationCandidate = {
	id: string;
	instructions?: string;
	output: Map<string | null, string>;
	originalOutput: Map<string | null, string>;
};

const MediaAltGenerationModalContent: Component<{
	state: {
		open: boolean;
		setOpen: (_open: boolean) => void;
	};
	imageUrl?: string;
	locales: Locale[];
	selectedLocales: Array<string | null>;
	currentAlt?: Map<string | null, string>;
	generations: MediaAltGenerationCandidate[];
	selectedGenerationId?: string;
	error?: string;
	isLoading: boolean;
	isApplying: boolean;
	callbacks: {
		onGenerate: (_values: GenerateValues) => void | Promise<void>;
		onAccept: () => void | Promise<void>;
		onClose: () => void;
		onSelect: (_id: string) => void;
		onToggleLocale: (_localeCode: string | null) => void;
		onEdit: (_id: string, _localeCode: string | null, _value: string) => void;
		onRevert: (_id: string, _localeCode: string | null) => void;
	};
}> = (props) => {
	// -----------------------------
	// State
	const [instructions, setInstructions] = createSignal("");

	// -----------------------------
	// Memos
	function generationLabel(index: number) {
		return T()("ai.media.alt.generate.response.item.label", {
			count: index + 1,
		});
	}
	const currentSelected = createMemo(() => {
		return (
			props.selectedGenerationId === undefined ||
			props.selectedGenerationId === CURRENT_ALT_ID
		);
	});
	const currentOutput = createMemo(
		() => props.currentAlt ?? new Map<string | null, string>(),
	);
	const activeGeneration = createMemo(() => {
		return props.generations.find(
			(generation) => generation.id === props.selectedGenerationId,
		);
	});
	const activeOutput = createMemo<Map<string | null, string>>(() => {
		if (currentSelected()) return currentOutput();
		return activeGeneration()?.output ?? currentOutput();
	});
	const activeDraftId = createMemo(() => {
		if (currentSelected()) return CURRENT_ALT_ID;
		return activeGeneration()?.id;
	});
	const outputLocales = createMemo(() =>
		props.locales.length ? props.locales : [{ code: null, label: null }],
	);
	const visibleLocales = createMemo(() =>
		outputLocales().filter((locale) =>
			props.selectedLocales.includes(locale.code),
		),
	);
	const isEdited = (
		generation: MediaAltGenerationCandidate,
		localeCode: string | null,
	) => {
		return (
			generation.output.get(localeCode) !==
			generation.originalOutput.get(localeCode)
		);
	};
	const outputLocaleCount = (output: Map<string | null, string>) => {
		return outputLocales().filter((locale) => output.get(locale.code)).length;
	};
	const localeLabel = (locale: {
		code: string | null;
		label: string | null;
	}) => {
		if (props.locales.length === 0) return T()("common.alt");
		return `${locale.label ?? locale.code} · ${locale.code}`;
	};
	const historyItems = createMemo<AiGenerationHistoryItem[]>(() => [
		{
			id: CURRENT_ALT_ID,
			label: T()("ai.media.alt.generate.history.current"),
			meta:
				props.locales.length <= 1
					? undefined
					: T()("ai.media.alt.generate.response.locale.count", {
							count: outputLocaleCount(currentOutput()),
							total: outputLocales().length,
						}),
		},
		...props.generations.map((generation, index) => ({
			id: generation.id,
			label: generationLabel(index),
			meta:
				props.locales.length <= 1
					? undefined
					: T()("ai.media.alt.generate.response.locale.count", {
							count: outputLocaleCount(generation.output),
							total: outputLocales().length,
						}),
		})),
	]);
	// -----------------------------
	// Functions
	const setOpen = (open: boolean) => {
		if (!open && props.state.open) props.callbacks.onClose();
		props.state.setOpen(open);
	};
	const generate = (event?: SubmitEvent) => {
		event?.preventDefault();
		if (
			props.isLoading ||
			props.isApplying ||
			props.selectedLocales.length === 0
		) {
			return;
		}

		const trimmedInstructions = instructions().trim();
		void props.callbacks.onGenerate({
			instructions: trimmedInstructions || undefined,
			localeCodes: props.selectedLocales,
		});
	};

	// -----------------------------
	// Effects
	createEffect(
		() => props.state.open,
		(open) => {
			if (open) setInstructions("");
		},
	);

	// -----------------------------
	// Render
	return (
		<AiGenerationDialog
			open={props.state.open}
			onOpenChange={setOpen}
			title={T()("ai.media.alt.generate.modal.title")}
			error={props.error}
			form={
				<form class="flex min-w-0 flex-col gap-4" onSubmit={generate}>
					<div class="rectangle-background relative flex h-32 min-w-0 md:h-60 items-center justify-center overflow-hidden rounded-md border border-border bg-background">
						<Show
							when={props.imageUrl}
							fallback={
								<div class="relative z-10 flex h-full items-center justify-center px-4 text-center text-sm text-body">
									{T()("ai.media.alt.generate.preview.empty")}
								</div>
							}
						>
							{(url) => (
								<img
									src={url()}
									alt=""
									class="relative z-10 h-full max-h-80 w-full object-contain p-2"
								/>
							)}
						</Show>
					</div>
					<Show when={props.locales.length > 1}>
						<div class="min-w-0">
							<FormLabel
								id="ai-media-alt-generation-locales"
								group
								label={T()("ai.media.alt.generate.locales.label")}
								theme="basic"
								rightSlot={
									<span class="text-xs text-muted">
										{T()("ai.media.alt.generate.locales.selected", {
											count: props.selectedLocales.length,
										})}
									</span>
								}
							/>
							<div
								role="group"
								aria-labelledby="ai-media-alt-generation-locales-label"
								class="flex min-w-0 flex-wrap gap-2"
							>
								<For each={props.locales}>
									{(locale) => {
										const selected = createMemo(() =>
											props.selectedLocales.includes(locale.code),
										);

										return (
											<Pill
												as="button"
												variant={selected() ? "primary-subtle" : "outline"}
												aria-pressed={selected() ? "true" : "false"}
												disabled={props.isLoading || props.isApplying}
												onClick={() =>
													props.callbacks.onToggleLocale(locale.code)
												}
											>
												{locale.label}
											</Pill>
										);
									}}
								</For>
							</div>
						</div>
					</Show>
					<div>
						<Textarea
							id="ai-media-alt-generation-instructions"
							name="ai-media-alt-generation-instructions"
							value={instructions()}
							onChange={setInstructions}
							onKeyDown={(event) => {
								if (
									!event.isComposing &&
									(event.metaKey || event.ctrlKey) &&
									event.key === "Enter"
								) {
									event.preventDefault();
									if (event.repeat) return;
									generate();
								}
							}}
							label={T()("ai.media.alt.generate.direction.label")}
							placeholder={T()(
								"ai.media.alt.generate.instructions.placeholder",
							)}
							rows={3}
						/>
					</div>
					<div class="mt-auto">
						<Button
							type="submit"
							variant="secondary"
							size="md"
							class="w-full"
							loading={props.isLoading}
							disabled={
								props.selectedLocales.length === 0 ||
								props.isLoading ||
								props.isApplying
							}
						>
							<TbOutlineSend size={14} aria-hidden="true" />
							{T()("ai.media.alt.generate.modal.generate")}
						</Button>
					</div>
				</form>
			}
			history={
				<AiGenerationHistory
					id="ai-media-alt-generation-history"
					items={historyItems()}
					activeItemId={props.selectedGenerationId}
					onSelect={props.callbacks.onSelect}
					loading={props.isLoading}
					disabled={props.isLoading || props.isApplying}
					loadingLabel={T()("ai.media.alt.generate.history.generating")}
					loadingMeta={T()("ai.media.alt.generate.history.generating.meta")}
				/>
			}
			selectedId={props.selectedGenerationId}
			action={
				<Button
					onClick={() => void props.callbacks.onAccept()}
					loading={props.isApplying}
					disabled={props.selectedLocales.length === 0 || props.isLoading}
				>
					{T()("ai.media.alt.generate.modal.accept")}
				</Button>
			}
		>
			<Show
				when={!props.isLoading}
				fallback={
					<div
						role="status"
						class="flex min-h-40 flex-col items-center justify-center gap-3 text-center md:h-full"
					>
						<span
							class="ai-action-button__surface flex h-11 min-w-11 items-center justify-center rounded-md border border-border text-primary"
							data-loading="true"
						>
							<TbOutlineWand size={16} aria-hidden="true" />
						</span>
						<div class="min-w-0 max-w-60">
							<p class="text-sm font-semibold text-title">
								{T()("ai.media.alt.generate.loading")}
							</p>
							<p class="mt-1 text-sm leading-5 text-body">
								{T()("ai.media.alt.generate.response.generating.description")}
							</p>
						</div>
					</div>
				}
			>
				<div class="space-y-4 p-1">
					<For each={visibleLocales()}>
						{(locale) => {
							const editableGeneration = createMemo(() => {
								if (currentSelected()) return undefined;
								return activeGeneration();
							});
							const canRevert = createMemo(() => {
								const generation = editableGeneration();
								if (!generation) return false;
								return isEdited(generation, locale.code);
							});
							const value = createMemo(
								() => activeOutput().get(locale.code) ?? "",
							);
							const fieldId = createMemo(
								() =>
									`ai-media-alt-generation-${props.selectedGenerationId ?? CURRENT_ALT_ID}-${locale.code}`,
							);

							return (
								<Textarea
									id={fieldId()}
									name={fieldId()}
									label={localeLabel(locale)}
									labelEnd={
										<Show when={canRevert()}>
											<Button
												variant="ghost"
												shape="square"
												size="xs"
												class="-my-0.5 pointer-coarse:-my-1"
												tooltip={T()("ai.media.alt.generate.response.revert")}
												onClick={() => {
													const generation = editableGeneration();
													if (!generation) return;
													document.getElementById(fieldId())?.focus();

													props.callbacks.onRevert(generation.id, locale.code);
												}}
											>
												<TbOutlineRotate size={14} aria-hidden="true" />
											</Button>
										</Show>
									}
									value={value()}
									onChange={(nextValue) => {
										const draftId = activeDraftId();
										if (!draftId) return;

										props.callbacks.onEdit(draftId, locale.code, nextValue);
									}}
									rows={2}
								/>
							);
						}}
					</For>
				</div>
			</Show>
		</AiGenerationDialog>
	);
};

const MediaAltGenerationModal: Component = () => {
	// -----------------------------
	// State
	const [currentAltDraft, setCurrentAltDraft] = createSignal<
		Map<string | null, string>
	>(new Map());
	const [generations, setGenerations] = createSignal<
		MediaAltGenerationCandidate[]
	>([]);
	const [selectedGenerationId, setSelectedGenerationId] =
		createSignal<string>();
	const [selectedLocales, setSelectedLocales] = createSignal<
		Array<string | null>
	>([]);
	const [clientError, setClientError] = createSignal<string>();
	let generationId = 0;
	let sessionId = crypto.randomUUID();
	let abortController: AbortController | undefined;

	// -----------------------------
	// Mutations
	const generateAlt = api.ai.useMediaAltGenerate();

	// -----------------------------
	// Memos
	const featureEnabled = createMemo(() =>
		siteStore.get.isAiFeatureEnabled("altGeneration"),
	);
	const modal = createMemo(() => aiModalsStore.getModal("mediaAltGeneration"));
	const target = createMemo(() => modal()?.data.target);
	const targetId = createMemo(() => modal()?.data.targetId);
	const isOpen = createMemo(() => modal() !== undefined);
	const previewUrl = createMemo(() => {
		const source = target()?.image();
		if (!source?.file) return source?.url ?? undefined;

		return createFilePreviewUrl(source.file);
	});
	const isLoading = createMemo(() => generateAlt.action.isPending);
	const responseError = createMemo(() => {
		return clientError() ?? generateAlt.errors()?.message;
	});
	const selectedGeneration = createMemo(() => {
		return generations().find(
			(generation) => generation.id === selectedGenerationId(),
		);
	});
	const currentSelected = createMemo(() => {
		return (
			selectedGenerationId() === undefined ||
			selectedGenerationId() === CURRENT_ALT_ID
		);
	});
	const activeOutput = createMemo(() => {
		if (currentSelected()) return currentAltDraft();
		return selectedGeneration()?.output ?? currentAltDraft();
	});

	// -----------------------------
	// Functions
	function draftOutput(
		output: Map<string | null, string>,
	): AiGeneratedContent<string> {
		if (output.has(null)) {
			return { kind: "value", value: output.get(null) ?? "" };
		}
		const translations: Record<string, string> = {};
		for (const [locale, value] of output) {
			if (locale !== null) translations[locale] = value;
		}
		return { kind: "translations", translations };
	}
	function buildCurrentAltDraft(target: MediaAltGenerationTarget) {
		const output = new Map(
			(target.media().alt ?? []).map((row) => [
				row.localeCode,
				row.value ?? "",
			]),
		);
		const locales = target.locales().length
			? target.locales().map((locale) => locale.code)
			: [null];
		for (const locale of locales) {
			if (!output.has(locale)) output.set(locale, "");
		}
		return output;
	}
	function buildGeneratedAlt(
		target: MediaAltGenerationTarget,
		output: Map<string | null, string>,
		targetLocaleCodes: Array<string | null>,
	): MediaTranslation[] {
		const rows = new Map(
			(target.media().alt ?? []).map((row) => [row.localeCode, row.value]),
		);
		for (const locale of targetLocaleCodes) {
			rows.set(locale, output.get(locale) ?? null);
		}
		return [...rows].map(([localeCode, value]) => ({ localeCode, value }));
	}

	const abortRequest = () => {
		abortController?.abort();
		abortController = undefined;
	};
	const clear = () => {
		sessionId = crypto.randomUUID();
		setCurrentAltDraft(new Map());
		setGenerations([]);
		setSelectedGenerationId(undefined);
		setSelectedLocales([]);
		setClientError(undefined);
		generateAlt.reset();
		aiModalsStore.setLoading(false);
		aiModalsStore.setApplying(false);
	};
	const close = (open: boolean) => {
		if (open) return;

		abortRequest();
		clear();
		aiModalsStore.close();
	};
	const generate = async (
		values: GenerateValues = {},
		requestTarget = target(),
		requestTargetId = targetId(),
		requestLocaleCodes = values.localeCodes ?? selectedLocales(),
	) => {
		const source = requestTarget?.image();
		if (
			!requestTarget ||
			!source ||
			!requestTargetId ||
			requestLocaleCodes.length === 0
		) {
			return;
		}

		try {
			abortRequest();
			abortController = new AbortController();
			setClientError(undefined);
			generateAlt.reset();
			aiModalsStore.setLoading(true);

			const preparedImage = await prepareAiImage(source, {
				signal: abortController.signal,
			});
			const media = requestTarget.media();
			const response = await generateAlt.action.mutate({
				signal: abortController.signal,
				body: {
					sessionId,
					instructions: values.instructions,
					previousResponses: generations().map((generation) => ({
						instructions: generation.instructions,
						output: draftOutput(generation.output),
					})),
					image: {
						data: preparedImage.data,
						mimeType: preparedImage.mimeType,
						detail: "low",
						filename: preparedImage.filename,
					},
					media: {
						id: media.id,
						name: mediaGenerationValue(media.name),
						alt: mediaGenerationValue(
							[...activeOutput()].map(([localeCode, value]) => ({
								localeCode,
								value,
							})),
						),
					},
					locale: {
						source:
							getDefaultTranslationLocale(requestTarget.locales()) ?? undefined,
						target: requestLocaleCodes.includes(null)
							? null
							: requestLocaleCodes.filter((locale) => locale !== null),
					},
				},
			});

			if (!isOpen() || targetId() !== requestTargetId) return;

			const id = `${Date.now()}-${generationId}`;
			generationId += 1;
			setGenerations((previous) => [
				...previous,
				{
					id,
					instructions: values.instructions,
					output: new Map(generatedContentEntries(response.data.output)),
					originalOutput: new Map(
						generatedContentEntries(response.data.output),
					),
				},
			]);
			setSelectedGenerationId(id);
		} catch (error) {
			if (
				(error instanceof DOMException && error.name === "AbortError") ||
				error instanceof LucidError ||
				!isOpen()
			) {
				return;
			}

			const message =
				error instanceof Error
					? error.message
					: T()("toasts.ai.media.alt.generate.error.message");
			setClientError(message);
			spawnToast({
				title: T()("toasts.ai.media.alt.generate.error.title"),
				message,
				status: "error",
			});
		} finally {
			if (targetId() === requestTargetId) {
				aiModalsStore.setLoading(false);
			}
		}
	};
	const accept = async () => {
		const activeTarget = target();
		const targetLocaleCodes = selectedLocales();
		if (!activeTarget || targetLocaleCodes.length === 0) return;

		try {
			aiModalsStore.setApplying(true);
			await activeTarget.setAlt(
				buildGeneratedAlt(activeTarget, activeOutput(), targetLocaleCodes),
			);
			close(false);
		} finally {
			aiModalsStore.setApplying(false);
		}
	};
	const editAltDraft = (
		id: string,
		localeCode: string | null,
		value: string,
	) => {
		if (id === CURRENT_ALT_ID) {
			setCurrentAltDraft((previous) =>
				new Map(previous).set(localeCode, value),
			);
			return;
		}

		setGenerations((previous) =>
			previous.map((generation) => {
				if (generation.id !== id) return generation;

				return {
					...generation,
					output: new Map(generation.output).set(localeCode, value),
				};
			}),
		);
	};
	const revertGeneration = (id: string, localeCode: string | null) => {
		setGenerations((previous) =>
			previous.map((generation) => {
				if (generation.id !== id) return generation;

				return {
					...generation,
					output: new Map(generation.output).set(
						localeCode,
						generation.originalOutput.get(localeCode) ?? "",
					),
				};
			}),
		);
	};
	const toggleLocale = (localeCode: string | null) => {
		if (isLoading() || aiModalsStore.get.isApplying) return;

		const selected = selectedLocales();
		if (selected.includes(localeCode)) {
			if (selected.length === 1) return;
			setSelectedLocales(selected.filter((item) => item !== localeCode));
			return;
		}

		setSelectedLocales([...selected, localeCode]);
	};

	// -----------------------------
	// Effects
	createEffect(
		() => !featureEnabled() && isOpen(),
		(shouldClose) => {
			if (shouldClose) close(false);
		},
	);

	createEffect(targetId, (id) => {
		untrack(() => {
			const activeTarget = target();
			if (!id || !activeTarget) return;

			clear();
			const localeCodes = activeTarget.locales().length
				? activeTarget.locales().map((locale) => locale.code)
				: [null];
			setCurrentAltDraft(buildCurrentAltDraft(activeTarget));
			setSelectedLocales(localeCodes);
			setSelectedGenerationId(CURRENT_ALT_ID);
			const currentOutput = activeTarget.media().alt;
			if (currentOutput?.some((row) => Boolean(row.value))) {
				return;
			}

			void generate({}, activeTarget, id, localeCodes);
		});
	});

	onSettled(() => () => {
		abortRequest();
		aiModalsStore.reset();
	});

	// -----------------------------
	// Render
	return (
		<Show when={featureEnabled()}>
			<MediaAltGenerationModalContent
				state={{
					open: isOpen(),
					setOpen: close,
				}}
				imageUrl={previewUrl()}
				locales={target()?.locales() ?? []}
				selectedLocales={selectedLocales()}
				currentAlt={currentAltDraft()}
				generations={generations()}
				selectedGenerationId={selectedGenerationId()}
				error={responseError()}
				isLoading={isLoading()}
				isApplying={aiModalsStore.get.isApplying}
				callbacks={{
					onGenerate: generate,
					onAccept: accept,
					onClose: () => {
						abortRequest();
						clear();
					},
					onSelect: setSelectedGenerationId,
					onToggleLocale: toggleLocale,
					onEdit: editAltDraft,
					onRevert: revertGeneration,
				}}
			/>
		</Show>
	);
};

export default MediaAltGenerationModal;
