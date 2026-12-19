import { mergeExtensions, type RichTextJson } from "@lucidcms/richtext";
import type { JSX } from "@solidjs/web";
import { createDocument, type Editor, type Extensions } from "@tiptap/core";
import classnames from "classnames";
import {
	type Accessor,
	createEffect,
	createMemo,
	createSignal,
	onCleanup,
	untrack,
} from "solid-js";
import { createTiptapEditor } from "solid-tiptap";
import { editorAttributes } from "@/components/Field/utils/field-feedback";
import safeDeepEqual from "@/utils/safe-deep-equal";
import { handleEditorLinkClick } from "./link-events";
import { createRichTextNodeViewExtensions } from "./nodeViews";
import type { RichTextOptions } from "./types";

/**
 * Removes runtime handlers from the option shape used to decide whether an
 * editor needs rebuilding. The stable wrapper below keeps those handlers live.
 */
const getEditorSetupOptions = (options?: RichTextOptions) => {
	if (!options) return undefined;

	return {
		...options,
		callbacks: undefined,
		references: undefined,
		validation: undefined,
	};
};

/**
 * Keeps callback, reference, and validation lookups current without changing
 * the object identity consumed by Tiptap for otherwise-equivalent options.
 */
const getEditorOptions = (options: () => RichTextOptions | undefined) => {
	const current = options();
	if (!current) return undefined;

	return {
		...current,
		get callbacks() {
			return options()?.callbacks;
		},
		get references() {
			return options()?.references;
		},
		get validation() {
			return options()?.validation;
		},
	} satisfies RichTextOptions;
};

/**
 * Builds the enabled Tiptap extension set for an editor instance. The caller's
 * extensions are merged last, so they can replace ours by name.
 */
const getExtensions = (options?: RichTextOptions, custom?: Extensions) =>
	mergeExtensions([
		...createRichTextNodeViewExtensions(options),
		...(custom ?? []),
	]).filter((extension) => {
		//* dropping the extension, not just the button, so the keyboard shortcut
		//* and pasted markup go with it
		const disabledBy: Record<string, boolean | undefined> = {
			heading: options?.headings === false,
			bold: options?.bold === false,
			italic: options?.italic === false,
			underline: options?.underline === false,
			strike: options?.strikethrough === false,
			bulletList: options?.bulletList === false,
			orderedList: options?.orderedList === false,
		};
		return disabledBy[extension.name] !== true;
	});

/** Resets undo history after external content replaces the document by re-registering the history plugin. */
const resetHistory = (instance: Editor) => {
	const plugin = instance.state.plugins.find(
		(candidate) =>
			"key" in candidate &&
			typeof candidate.key === "string" &&
			candidate.key.startsWith("history$"),
	);
	if (!plugin) return;
	instance.unregisterPlugin("history");
	instance.registerPlugin(plugin);
};

/** Creates and synchronizes the shared rich-text editor instance. */
const useEditor = (config: {
	value: RichTextJson | null;
	onChange: (value: RichTextJson) => void;
	disabled?: boolean;
	options?: RichTextOptions;
	/** Extra Tiptap extensions, read once when the editor is created. */
	extensions?: Extensions;
	/** Forwarded to the editable area without replacing the editor. */
	aria: JSX.AriaAttributes;
	compact?: boolean;
}): {
	editor: Accessor<Editor | undefined>;
	focused: Accessor<boolean>;
	setContainer: (el: HTMLDivElement) => void;
} => {
	// ----------------------------------------
	// State & Hooks
	const [focused, setFocused] = createSignal(false);
	const [container, setContainer] = createSignal<HTMLElement>();
	const editorOptions = createMemo(
		() => getEditorOptions(() => config.options),
		{
			equals: (previous, next) =>
				safeDeepEqual(
					getEditorSetupOptions(previous),
					getEditorSetupOptions(next),
				),
		},
	);

	const attributes = createMemo(() => ({
		role: "textbox",
		class: classnames(
			"rich-text-content text-sm text-title focus:outline-none",
			editorOptions()?.appearance === "seamless"
				? "min-h-[60vh] py-3"
				: ["p-3", config.compact ? "min-h-16 short:min-h-12" : "min-h-48"],
		),
		...editorAttributes({
			"aria-disabled": config.disabled ? "true" : undefined,
			...config.aria,
		}),
	}));

	const editor = createTiptapEditor(() => {
		//* the editor waits for the element ref
		const element = container();
		const options = editorOptions();

		return untrack(() => ({
			element,
			extensions: getExtensions(options, config.extensions),
			editorProps: {
				attributes: attributes(),
				handleDOMEvents: {
					click: (_view, event) => handleEditorLinkClick(container(), event),
				},
			},
			editable: !config.disabled,
			content: config.value,
			onUpdate: ({ editor: instance }) => {
				if (config.disabled) return;
				const value = instance.getJSON();
				config.onChange(value);
			},
			onFocus: () => setFocused(true),
			onBlur: () => setFocused(false),
		}));
	});

	// ----------------------------------------
	// Effects
	createEffect(
		() => ({ instance: editor(), attributes: attributes() }),
		({ instance, attributes }) => {
			if (!instance || instance.options.editorProps.attributes === attributes) {
				return;
			}
			instance.setOptions({
				editorProps: { ...instance.options.editorProps, attributes },
			});
		},
	);
	createEffect(
		() => config.value,
		(value) => {
			const instance = editor();
			if (!instance || instance.isFocused) return;
			//* A toolbar command can update the value while the editor is blurred. Compare
			//* ProseMirror documents so an echoed edit keeps its selection and undo history.
			const next = createDocument(value, instance.schema);
			if (instance.state.doc.eq(next)) return;
			instance.commands.setContent(next, {
				emitUpdate: false,
			});
			resetHistory(instance);
		},
	);
	createEffect(
		() => config.disabled,
		(disabled) => {
			const instance = editor();
			if (!instance) return;
			instance.setEditable(!disabled);
		},
	);

	// ----------------------------------------
	// Cleanup
	onCleanup(() => {
		const instance = editor();
		if (instance) {
			instance.destroy();
		}
	});

	// ----------------------------------------
	// Return
	return {
		editor,
		focused,
		setContainer,
	};
};

export default useEditor;
