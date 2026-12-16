import { indentWithTab } from "@codemirror/commands";
import { Compartment, Prec } from "@codemirror/state";
import { EditorView, keymap, placeholder } from "@codemirror/view";
import type { JSX } from "@solidjs/web";
import type { ErrorResult, FieldError } from "@types";
import classnames from "classnames";
import { basicSetup } from "codemirror";
import { createCodeMirror } from "solid-codemirror";
import { TbOutlineChevronDown } from "solid-icons/tb";
import {
	type Component,
	createEffect,
	createMemo,
	createSignal,
	For,
	omit,
	Show,
	untrack,
} from "solid-js";
import Field from "@/components/Field/Field";
import {
	editorAttributes,
	fieldFeedback,
} from "@/components/Field/utils/field-feedback";
import Menu from "@/components/Menu/Menu";
import T from "@/translations";
import { getCodeLanguageLabel } from "./utils/code-field-languages";
import createCodeAppearance from "./utils/create-code-appearance";

export interface CodeEditorProps extends JSX.AriaAttributes {
	id: string;
	name: string;
	value: string;
	onChange: (_value: string) => void;
	/** Such as "json" or "html". */
	language: string;
	/** Languages the user can switch between. */
	languages?: string[];
	onLanguageChange?: (_language: string) => void;
	/** Highlights syntax errors. JSON only. */
	lint?: boolean;
	/** Formats the content on blur. JSON only. */
	format?: boolean;
	label?: string;
	placeholder?: string;
	description?: string;
	errors?: ErrorResult | FieldError;
	required?: boolean;
	disabled?: boolean;
	onBlur?: () => void;
	labelStart?: JSX.Element;
	labelEnd?: JSX.Element;
	/** Applied to the field. Target `[data-code-editor-control]` for the editor. */
	class?: string;
}

const CODE_EDITOR_MIN_HEIGHT = "9rem";
const isBlank = (value: string) => value.trim() === "";
/** Formats JSON, returning an empty string for blank content or undefined for invalid JSON. */
const formatJson = (doc: string) => {
	if (isBlank(doc)) return "";
	try {
		return JSON.stringify(JSON.parse(doc), null, 2);
	} catch {
		//* the lint error already explains why
		return undefined;
	}
};

/**
 * A code editor with syntax highlighting, a label, description and validation
 * errors.
 *
 * @example
 * ```tsx
 * import { CodeEditor } from "@lucidcms/admin/components";
 * import { useTranslation } from "@lucidcms/admin/hooks";
 *
 * const { t } = useTranslation();
 *
 * return (
 * 	<CodeEditor
 * 		id="schema"
 * 		name="schema"
 * 		label={t("structured.data")}
 * 		language="json"
 * 		value={schema()}
 * 		onChange={setSchema}
 * 		lint
 * 		format
 * 	/>
 * );
 * ```
 */
const CodeEditor: Component<CodeEditorProps> = (props) => {
	// ----------------------------------------
	// State & Hooks
	const ariaProps = omit(
		props,
		"id",
		"name",
		"value",
		"onChange",
		"language",
		"languages",
		"onLanguageChange",
		"lint",
		"format",
		"label",
		"placeholder",
		"description",
		"errors",
		"required",
		"disabled",
		"onBlur",
		"labelStart",
		"labelEnd",
		"class",
	);
	const [inputFocus, setInputFocus] = createSignal(false);
	const [parseError, setParseError] = createSignal<string | null>(null);

	// ----------------------------------------
	// Memos
	const code = createMemo(() =>
		typeof props.value === "string" ? props.value : "",
	);
	/** Only shown when there are languages to switch between. */
	const showToolbar = createMemo(() => (props.languages?.length ?? 0) > 1);
	const languageOptions = createMemo(() =>
		(props.languages ?? []).map((language) => ({
			value: language,
			label: getCodeLanguageLabel(language),
		})),
	);
	const selectedLanguageLabel = createMemo(
		() =>
			languageOptions().find((option) => option.value === props.language)
				?.label ?? getCodeLanguageLabel(props.language),
	);
	/** Syntax errors take priority over server errors. */
	const displayErrors = createMemo(() => {
		const local = parseError();
		if (local) {
			return {
				key: props.name,
				localeCode: null,
				message: {
					type: "lucid.literal",
					value: `${local}. ${T()("fields.json.invalid.save.warning")}.`,
				},
			} satisfies FieldError;
		}
		return props.errors;
	});

	// ----------------------------------------
	// CodeMirror
	const {
		ref: editorRef,
		editorView,
		createExtension,
	} = createCodeMirror({
		onValueChange: (value) => {
			if (props.lint) {
				if (isBlank(value)) {
					setParseError(null);
				} else {
					try {
						JSON.parse(value);
						setParseError(null);
					} catch (error) {
						setParseError((error as SyntaxError).message);
					}
				}
			}
			props.onChange(value);
		},
	});

	//* not createEditorReadonly, which keeps the editor in the tab order, unlike other disabled fields
	createExtension(() => EditorView.editable.of(props.disabled !== true));

	createExtension(() =>
		EditorView.contentAttributes.of(
			editorAttributes({
				"aria-label": props.label || props.name,
				"aria-description": T()("fields.code.leave"),
				"aria-required": props.required ? "true" : undefined,
				"aria-disabled": props.disabled ? "true" : undefined,
				...ariaProps,
				...fieldFeedback(props, { errors: displayErrors() }),
			}),
		),
	);

	const lintCompartment = new Compartment();

	const reconfigureSetup = createExtension(basicSetup);
	//* a value from elsewhere, eg. undo, replaces the document, and the editor's own undo history with it, so that can't work against text that is no longer there
	createEffect(
		() => [editorView(), code()] as const,
		([view, value]) => {
			if (!view) return;
			const current = view.state.doc.toString();
			if (current === value) return;

			//* the change reaches onChange, which reads the field's current state
			untrack(() => {
				view.dispatch({
					changes: { from: 0, to: current.length, insert: value },
				});
				reconfigureSetup([]);
				reconfigureSetup(basicSetup);
			});
		},
	);
	createExtension(keymap.of([indentWithTab]));
	createExtension(() =>
		props.placeholder ? placeholder(props.placeholder) : [],
	);
	createExtension(lintCompartment.of([]));
	createCodeAppearance({
		editorView,
		createExtension,
		language: () => props.language,
	});
	createExtension(EditorView.lineWrapping);
	createExtension(
		Prec.highest(
			EditorView.theme({
				"&": {
					minHeight: CODE_EDITOR_MIN_HEIGHT,
					overflow: "hidden",
				},
				".cm-scroller": {
					alignItems: "stretch",
					minHeight: CODE_EDITOR_MIN_HEIGHT,
				},
				".cm-content": {
					minHeight: CODE_EDITOR_MIN_HEIGHT,
				},
				".cm-gutters": {
					minHeight: CODE_EDITOR_MIN_HEIGHT,
				},
				".cm-gutter": {
					minHeight: CODE_EDITOR_MIN_HEIGHT,
				},
			}),
		),
	);
	createExtension(
		EditorView.updateListener.of((update) => {
			if (!update.focusChanged) return;

			setInputFocus(update.view.hasFocus);
			if (update.view.hasFocus) return;

			props.onBlur?.();
		}),
	);
	createExtension(
		EditorView.domEventHandlers({
			//* formatting is an edit in the editor, so it can be undone there and doesn't arrive back as an outside change that clears the history
			blur(_event, view) {
				if (!props.format) return;

				const doc = view.state.doc.toString();
				const formatted = formatJson(doc);
				if (formatted === undefined) return;

				setParseError(null);
				if (formatted !== doc) {
					view.dispatch({
						changes: { from: 0, to: doc.length, insert: formatted },
					});
				}
			},
			//* plain keys such as Escape and Tab stay with the editor, while Cmd/Ctrl shortcuts reach the page, including undo and redo when the editor has nothing to undo
			keydown(e) {
				if (!e.metaKey && !e.ctrlKey) e.stopPropagation();
			},
		}),
	);

	// ----------------------------------------
	// Effects
	let lintLoadId = 0;
	createEffect(
		() => [editorView(), props.lint === true] as const,
		([view, enabled]) => {
			if (!view) return;

			const loadId = ++lintLoadId;
			if (!enabled) {
				view.dispatch({ effects: lintCompartment.reconfigure([]) });
				return;
			}

			Promise.all([import("@codemirror/lint"), import("@codemirror/lang-json")])
				.then(([lint, json]) => {
					if (loadId !== lintLoadId) return;
					const jsonLinter = json.jsonParseLinter();
					view.dispatch({
						effects: lintCompartment.reconfigure([
							lint.linter((target) =>
								isBlank(target.state.doc.toString()) ? [] : jsonLinter(target),
							),
							lint.lintGutter(),
						]),
					});
				})
				.catch(() => {
					if (loadId !== lintLoadId) return;
					view.dispatch({ effects: lintCompartment.reconfigure([]) });
				});
		},
	);

	// ----------------------------------------
	// Render
	return (
		<Field.Root
			id={props.id}
			required={props.required}
			disabled={props.disabled}
			errors={displayErrors()}
			class={props.class}
		>
			<Field.Label start={props.labelStart} end={props.labelEnd}>
				{props.label}
			</Field.Label>
			<div
				data-code-editor
				class={classnames("overflow-hidden rounded-md border bg-input", {
					"field-border": !displayErrors() && !inputFocus(),
					"focus-field-active": inputFocus(),
					"border-danger": !!displayErrors() && !inputFocus(),
					"opacity-80 cursor-not-allowed": props.disabled,
				})}
			>
				<Show when={showToolbar()}>
					<div class="flex items-center border-b border-border bg-(--lucid-code-toolbar) px-2 py-1.5">
						<Menu.Root gutter={5} placement="bottom-start">
							<Menu.Trigger
								data-code-editor-language
								id={`${props.id}-language`}
								aria-label={`${T()("fields.code.language.aria.label")}, ${selectedLanguageLabel()}`}
								variant="ghost"
								size="xs"
								disabled={props.disabled}
							>
								<span class="truncate">{selectedLanguageLabel()}</span>
								<TbOutlineChevronDown
									size={13}
									class="text-icon"
									aria-hidden="true"
								/>
							</Menu.Trigger>
							<Menu.Content class="z-70" compact>
								<For each={languageOptions()}>
									{(option) => (
										<Menu.Item
											selected={props.language === option.value}
											onSelect={() => props.onLanguageChange?.(option.value)}
										>
											{option.label}
										</Menu.Item>
									)}
								</For>
							</Menu.Content>
						</Menu.Root>
					</div>
				</Show>
				<div
					data-code-editor-control
					data-owns-undo
					id={props.id}
					ref={editorRef}
					class={classnames("min-h-36 overflow-hidden", {
						"pointer-events-none": props.disabled,
					})}
				/>
			</div>
			<Field.Error />
			<Show when={props.description}>
				{(description) => (
					<Field.Description>{description()}</Field.Description>
				)}
			</Show>
		</Field.Root>
	);
};

export default CodeEditor;
