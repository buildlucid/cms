import { debounce } from "@solid-primitives/scheduled";
import type { JSX } from "@solidjs/web";
import { Editor } from "@tiptap/core";
import type { Agent, AgentReferenceInput, AgentScreen } from "@types";
import classnames from "classnames";
import { TbOutlineArrowUp, TbOutlinePlayerStop } from "solid-icons/tb";
import {
	type Component,
	createEffect,
	createMemo,
	createSignal,
	onCleanup,
	onSettled,
	Show,
	untrack,
} from "solid-js";
import AgentMarkdownPill from "@/components/AgentMarkdownPill/AgentMarkdownPill";
import AgentReferenceFiles from "@/components/AgentReferenceFiles/AgentReferenceFiles";
import AgentScreenBadge from "@/components/AgentScreenBadge/AgentScreenBadge";
import Button from "@/components/Button/Button";
import ErrorMessage from "@/components/ErrorMessage/ErrorMessage";
import useAgentUploads from "@/hooks/useAgentUploads/useAgentUploads";
import useFileDrop from "@/hooks/useFileDrop/useFileDrop";
import useFirstPaint from "@/hooks/useFirstPaint/useFirstPaint";
import useMediaGeneration, {
	type MediaGenerationTarget,
} from "@/hooks/useMediaGeneration/useMediaGeneration";
import T from "@/translations";
import {
	type AgentReferenceItem,
	agentReferenceItem,
	agentReferenceKey,
	mergeAgentReferences,
} from "@/utils/agent-references";
import { mediaGenerationTypes } from "@/utils/media-generation";
import { readDraft, restoreSubmittedDraft, writeDraft } from "./draft";
import { composerExtensions, isBlank } from "./editor";
import AgentCapabilityHints from "./parts/AgentCapabilityHints";
import AgentReferenceMenu from "./parts/AgentReferenceMenu";

/** Lets a page put text into the box, such as a queued message taken back to edit. */
export interface AgentComposerHandle {
	/** Bare references are filled in from `referenceDetails` when they are known. */
	insert: (
		markdown: string,
		references?: (AgentReferenceInput | AgentReferenceItem)[],
	) => void;
	/** Attaches a resource, or removes it when it is already attached. */
	toggleReference: (
		reference: AgentReferenceInput | AgentReferenceItem,
	) => void;
	/** Attaches resources, keeping any already attached. */
	attach: (references: (AgentReferenceInput | AgentReferenceItem)[]) => void;
	focus: () => void;
}

export interface AgentComposerProps {
	placeholder: string;
	/** The agent files are uploaded for. Uploading is off without it. */
	agentKey?: string;
	/** Resource types the add menu offers. */
	features?: Agent["features"];
	/** What the agent can do, shown on attached files and in the toolbar. */
	capabilities?: Agent["capabilities"];
	/**
	 * Shows the agent's capabilities in the toolbar.
	 * @default true
	 */
	capabilityHints?: boolean;
	/** Current details for resources already linked to the chat, keyed by `agentReferenceKey`. */
	referenceDetails?: Readonly<Record<string, AgentReferenceItem>>;
	/** Resolves false when the message was not accepted, which puts it back in the box. */
	onSubmit: (
		text: string,
		mode: "send" | "steer",
		references: AgentReferenceItem[],
	) => boolean | Promise<boolean>;
	/** Turns the send button into a stop button while the box is empty. */
	onStop?: () => void;
	/** ↑ in an empty box. Returns false when there is nothing to take back. */
	onEditLast?: () => boolean;
	/** The agent is working: messages queue when `queueable`, and Mod + Enter steers. */
	busy?: boolean;
	queueable?: boolean;
	disabled?: boolean;
	autofocus?: boolean;
	/** Reports whether the composer is empty, including a restored draft. */
	onBlankChange?: (blank: boolean) => void;
	/** A new chat expands into the space left by suggestions. Replies float attachments above the box. */
	variant: "new" | "expanded" | "panel" | "reply";
	/** Reports whether any files are attached, so a page can make room for them. */
	onAttachedChange?: (attached: boolean) => void;
	/** Reports the attached resources, so a page can show which ones are selected. Undefined once the box closes. */
	onReferencesChange?: (references: AgentReferenceItem[] | undefined) => void;
	/** Keeps an unsent draft for the browser session. */
	draftKey?: string;
	/** Controls before the add menu. */
	controls?: JSX.Element;
	header?: JSX.Element;
	/** The admin screen the message goes with, shown as a pill above it. */
	screen?: AgentScreen;
	end?: JSX.Element;
	class?: string;
	/** Receives the box's handle, then undefined once it unmounts, eg. while an interaction replaces it. */
	ref?: (handle: AgentComposerHandle | undefined) => void;
}

/**
 * The message box for talking to the agent. It supports markdown formatting as
 * you type, shows a formatting pill when text is selected, and sends markdown.
 * Enter sends, or queues while the agent is busy; Mod + Enter steers; Shift +
 * Enter adds a line. It grows with its content, then scrolls. Files dropped on
 * it or picked from the add menu upload as the user's personal media and
 * attach once they finish.
 */
const AgentComposer: Component<AgentComposerProps> = (props) => {
	// ----------------------------------------
	// State & Hooks
	const [editor, setEditor] = createSignal<Editor>();
	const [blank, setBlank] = createSignal(true);
	const painted = useFirstPaint();
	let container: HTMLDivElement | undefined;
	let fileInput: HTMLInputElement | undefined;
	const [submitting, setSubmitting] = createSignal(false);
	//* Seed the saved draft once. An effect handles key changes.
	const draft = untrack(() => readDraft(props.draftKey));
	const [references, setReferences] = createSignal(draft.references);
	const uploads = useAgentUploads({
		agentKey: () => props.agentKey,
		onUploaded: (reference) =>
			setReferences((current) => mergeAgentReferences(current, [reference])),
	});
	const fileDrop = useFileDrop({
		enabled: () => canUpload(),
		onDrop: uploads.add,
	});
	const mediaGeneration = useMediaGeneration();
	const generationTarget: MediaGenerationTarget = {
		types: () =>
			mediaGenerationTypes.filter(
				(type) => props.features?.media.generate[type] === true,
			),
		image: () => null,
		setFile: (file, ai) =>
			ai ? uploads.addGenerated(file, ai) : uploads.add([file]),
	};

	// ----------------------------------------
	// Memos
	const label = createMemo(() => T()("agent.composer.label"));
	const canUpload = createMemo(
		() =>
			props.agentKey !== undefined &&
			props.features?.media.upload === true &&
			!props.disabled,
	);
	const canGenerate = createMemo(
		() =>
			canUpload() && mediaGeneration.targetTypes(generationTarget).length > 0,
	);
	const unsupportedReferences = createMemo(() => {
		const features = props.features;
		return (
			features !== undefined &&
			references().some((reference) =>
				reference.type === "media"
					? !(features.media.attach || features.media.upload)
					: reference.type === "document"
						? !features.documents.attach
						: !features.requests.attach,
			)
		);
	});

	// ----------------------------------------
	// Functions
	const addReferences = (added: (AgentReferenceInput | AgentReferenceItem)[]) =>
		setReferences((current) =>
			mergeAgentReferences(
				current,
				added.map((reference) =>
					agentReferenceItem(reference, props.referenceDetails),
				),
			),
		);
	//* the key is taken when the save is scheduled, so switching chats never mixes drafts
	const saveDraft = debounce(writeDraft, 300);
	const flushDraft = (key: string | undefined) => {
		saveDraft.clear();
		const instance = editor();
		if (!instance) return;
		writeDraft(key, {
			text: instance.getMarkdown(),
			references: references(),
		});
	};
	const updateDraft = (
		instance: Editor,
		key: string | undefined,
		current: AgentReferenceItem[],
	) => {
		const empty = isBlank(instance) && current.length === 0;
		setBlank(empty);
		untrack(() => props.onBlankChange?.(empty));
		saveDraft(key, { text: instance.getMarkdown(), references: current });
	};

	const submit = async (mode: "send" | "steer") => {
		const instance = editor();
		if (
			!instance ||
			submitting() ||
			props.disabled ||
			uploads.uploading() ||
			unsupportedReferences() ||
			(isBlank(instance) && references().length === 0)
		) {
			return;
		}
		if (props.busy && !props.queueable) return;

		const key = props.draftKey;
		const submitted = {
			text: instance.getMarkdown().trim(),
			references: references(),
		};
		setReferences([]);
		//* cleared straight away, and restored if the message is not accepted
		instance.commands.clearContent(true);
		saveDraft.clear();
		writeDraft(key, { text: "", references: [] });
		setSubmitting(true);
		let accepted = false;
		try {
			accepted = await props.onSubmit(
				submitted.text,
				mode === "steer" && props.busy && props.queueable ? "steer" : "send",
				submitted.references,
			);
		} finally {
			if (!accepted) {
				if (!instance.isDestroyed && props.draftKey === key) {
					const restored = restoreSubmittedDraft(submitted, {
						text: instance.getMarkdown().trim(),
						references: references(),
					});
					setReferences(restored.references);
					instance.commands.setContent(restored.text, {
						contentType: "markdown",
						emitUpdate: true,
					});
				} else {
					writeDraft(key, restoreSubmittedDraft(submitted, readDraft(key)));
				}
			}
			setSubmitting(false);
		}
	};

	// ----------------------------------------
	// Effects
	//* created once on mount, which never re-runs; TipTap reads props such as the
	//* placeholder while building, so a tracking scope would rebuild it on every change
	onSettled(() => {
		const instance = new Editor({
			element: container,
			extensions: composerExtensions({
				placeholder: () => untrack(() => props.placeholder),
				keys: {
					submit: (mode) => void submit(mode),
					editLast: () =>
						references().length === 0 && (props.onEditLast?.() ?? false),
				},
			}),
			content: draft.text,
			contentType: "markdown",
			autofocus: false,
			editable: !props.disabled,
			editorProps: {
				attributes: () => ({
					class:
						"agent-markdown agent-markdown-compact grow shrink-0 px-4 pt-2.5 pb-3.5 outline-hidden group-data-screen/message:pt-0 short:py-0",
					"aria-label": untrack(label),
					"aria-multiline": "true",
					role: "textbox",
				}),
			},
			onUpdate: ({ editor: updated }) => {
				updateDraft(updated, props.draftKey, references());
			},
		});
		setEditor(instance);
		props.ref?.({
			insert: (markdown, added = []) => {
				addReferences(added);
				const joined = isBlank(instance)
					? markdown
					: `${instance.getMarkdown().trim()}\n\n${markdown}`;
				instance.commands.setContent(joined, {
					contentType: "markdown",
					emitUpdate: true,
				});
				instance.commands.focus("end");
			},
			toggleReference: (reference) => {
				const key = agentReferenceKey(reference);
				setReferences((current) =>
					current.some((item) => agentReferenceKey(item) === key)
						? current.filter((item) => agentReferenceKey(item) !== key)
						: [
								...current,
								agentReferenceItem(reference, props.referenceDetails),
							],
				);
			},
			attach: (added) => {
				addReferences(added);
				instance.commands.focus("end");
			},
			focus: () => instance.commands.focus("end"),
		});
		//* a route can mount before it is shown, so focusing waits a frame for the box to be on screen
		if (props.autofocus && window.matchMedia("(pointer: fine)").matches) {
			const frame = requestAnimationFrame(() => {
				//* Respect a control already in use, such as the Home view tabs.
				if (document.activeElement === document.body) {
					instance.commands.focus("end");
				}
			});
			return () => cancelAnimationFrame(frame);
		}
	});
	//* Track the previous key in compute because the first deferred apply has none.
	createEffect(
		(last?: readonly [string | undefined, string | undefined]) =>
			[props.draftKey, last?.[0]] as const,
		([key, previous]) => {
			const instance = untrack(editor);
			if (!instance) return;
			uploads.clear();
			untrack(() => flushDraft(previous));
			const restored = readDraft(key);
			setReferences(restored.references);
			instance.commands.setContent(restored.text, {
				contentType: "markdown",
				emitUpdate: false,
			});
		},
		{ defer: true },
	);
	createEffect(
		() => props.disabled,
		(disabled) => {
			untrack(editor)?.setEditable(!disabled, false);
		},
		{ defer: true },
	);
	//* Redraw the placeholder and accessible name without rebuilding the editor or losing the draft.
	createEffect(
		() => [props.placeholder, label()] as const,
		() => {
			const instance = untrack(editor);
			instance?.view.dispatch(instance.state.tr);
		},
		{ defer: true },
	);

	createEffect(
		() => references().length > 0 || uploads.uploads().length > 0,
		(attached) => {
			untrack(() => props.onAttachedChange?.(attached));
		},
	);
	createEffect(references, (current) => {
		untrack(() => props.onReferencesChange?.(current));
	});
	onCleanup(() => props.onReferencesChange?.(undefined));
	createEffect(
		() => [editor(), props.draftKey, references()] as const,
		([instance, key, current]) => {
			if (instance) updateDraft(instance, key, current);
		},
	);

	//* A reload can interrupt a pending save without unmounting the composer.
	const onPageHide = () => flushDraft(props.draftKey);
	window.addEventListener("pagehide", onPageHide);
	onCleanup(() => {
		window.removeEventListener("pagehide", onPageHide);
		props.ref?.(undefined);
		flushDraft(props.draftKey);
		editor()?.destroy();
	});

	// ----------------------------------------
	// Render
	return (
		<div class={props.class} {...fileDrop.handlers}>
			<input
				ref={fileInput}
				type="file"
				multiple
				class="hidden"
				tabindex={-1}
				aria-hidden="true"
				onChange={(event) => {
					uploads.add(Array.from(event.currentTarget.files ?? []));
					event.currentTarget.value = "";
				}}
			/>
			<AgentReferenceFiles
				references={references()}
				uploads={uploads.uploads()}
				onRemoveUpload={(upload) => uploads.remove(upload.id)}
				capabilities={props.capabilities}
				class={
					props.variant === "reply"
						? "pointer-events-none absolute inset-x-0 bottom-full z-10 mb-2 short:static short:mb-0 short:pointer-events-auto [&>li]:pointer-events-auto"
						: "-mx-1"
				}
				onRemove={(removed) =>
					setReferences((current) =>
						current.filter(
							(reference) =>
								agentReferenceKey(reference) !== agentReferenceKey(removed),
						),
					)
				}
			/>
			<form
				class="@container/composer relative rounded-2xl border field-border bg-input shadow-raised transition-colors focus-field"
				onSubmit={(event) => {
					event.preventDefault();
					void submit("send");
				}}
			>
				<Show when={fileDrop.dragging()}>
					<div class="pointer-events-none absolute inset-0 z-20 flex items-center justify-center rounded-2xl border-2 border-dashed border-primary bg-card/90 text-sm font-medium text-title">
						{T()("agent.uploads.drop")}
					</div>
				</Show>
				<Show when={props.header}>
					{(header) => (
						<div class="overflow-hidden rounded-t-2xl">{header()}</div>
					)}
				</Show>
				<Show when={props.screen}>
					{(screen) => (
						<div class="flex px-3 pt-3">
							<AgentScreenBadge
								screen={screen()}
								variant="pill"
								builder={props.features?.builder}
							/>
						</div>
					)}
				</Show>
				<ErrorMessage
					theme="basic"
					class="px-4 pt-3"
					message={
						unsupportedReferences()
							? T()("agent.references.unsupported")
							: undefined
					}
				/>
				<div
					ref={container}
					data-screen={props.screen ? "" : undefined}
					class={classnames(
						"group/message mt-2 flex max-h-[min(40vh,20rem)] flex-col overflow-y-auto",
						//* Round to whole lines on short screens so the first visible line isn't clipped.
						"short:mb-2 short:min-h-6 short:max-h-[round(18dvh,1.5rem)]",
						{
							"min-h-16": props.variant === "new",
							"min-h-40": props.variant === "expanded",
							"min-h-24": props.variant === "panel",
							"transition-[min-height] duration-160 ease-emphasized motion-reduce:transition-none":
								(props.variant === "new" || props.variant === "expanded") &&
								painted(),
						},
					)}
				>
					{/* Keep the fade sticky and ordered after TipTap's appended editor. */}
					<div
						aria-hidden="true"
						class="pointer-events-none sticky bottom-0 z-1 order-last -mt-2.5 h-2.5 shrink-0 bg-linear-to-t from-input to-transparent short:hidden"
					/>
				</div>
				<Show when={editor()}>
					{(instance) => <AgentMarkdownPill editor={instance()} />}
				</Show>
				<div class="flex min-w-0 flex-wrap items-center gap-1 px-2 pb-2 @lg/composer:flex-nowrap @xl/composer:px-3 @xl/composer:pb-3">
					<div class="contents @lg/composer:flex @lg/composer:min-w-0 @lg/composer:max-w-[50cqi] @lg/composer:items-center @lg/composer:gap-1 @lg/composer:empty:hidden">
						{props.controls}
					</div>
					<AgentReferenceMenu
						features={props.features}
						references={references()}
						disabled={props.disabled || submitting()}
						onUpload={canUpload() ? () => fileInput?.click() : undefined}
						onGenerate={
							canGenerate()
								? () => mediaGeneration.open(generationTarget)
								: undefined
						}
						onSelect={(type, selected) =>
							setReferences((current) => [
								...current.filter((reference) => reference.type !== type),
								...selected,
							])
						}
					/>
					<Show when={props.capabilityHints !== false}>
						<AgentCapabilityHints capabilities={props.capabilities} />
					</Show>
					<div class="ms-auto flex min-w-0 flex-1 items-center justify-end gap-1">
						{props.end}
						<Show
							when={!(props.onStop && blank())}
							fallback={
								<Button
									shape="circle"
									size="sm"
									variant="secondary"
									class="shrink-0"
									onClick={() => props.onStop?.()}
									aria-label={T()("agent.composer.stop")}
									tooltip={T()("agent.composer.stop")}
								>
									<TbOutlinePlayerStop size={14} />
								</Button>
							}
						>
							<Button
								type="submit"
								shape="circle"
								size="sm"
								class="shrink-0"
								disabled={
									blank() ||
									uploads.uploading() ||
									unsupportedReferences() ||
									submitting() ||
									props.disabled ||
									(props.busy && !props.queueable)
								}
								aria-label={T()(
									props.busy ? "agent.composer.queue" : "agent.composer.send",
								)}
								tooltip={T()(
									props.busy && props.queueable
										? "agent.composer.hint.busy"
										: "agent.composer.send",
								)}
							>
								<TbOutlineArrowUp size={16} />
							</Button>
						</Show>
					</div>
				</div>
			</form>
		</div>
	);
};

export default AgentComposer;
