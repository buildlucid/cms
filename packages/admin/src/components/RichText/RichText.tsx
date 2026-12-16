import type { RichTextJson } from "@lucidcms/richtext";
import type { JSX } from "@solidjs/web";
import type { Extensions } from "@tiptap/core";
import type { ErrorResult, FieldError } from "@types";
import classnames from "classnames";
import { type Component, createMemo, omit, Show, untrack } from "solid-js";
import Field from "@/components/Field/Field";
import { fieldFeedback } from "@/components/Field/utils/field-feedback";
import T from "@/translations";
import { richTextHasContent } from "./helpers";
import { createMentionExtension } from "./mentions";
import Toolbar from "./parts/Toolbar";
import type { RichTextMentionOption, RichTextOptions } from "./types";
import useEditor from "./useEditor";

export interface RichTextProps extends JSX.AriaAttributes {
	id: string;
	name: string;
	value: RichTextJson | null | undefined;
	onChange: (_value: RichTextJson) => void;
	label?: string;
	placeholder?: string;
	description?: string;
	errors?: ErrorResult | FieldError;
	required?: boolean;
	disabled?: boolean;
	/** @default true */
	headings?: boolean;
	/** @default true */
	bold?: boolean;
	/** @default true */
	italic?: boolean;
	/** @default true */
	underline?: boolean;
	/** @default true */
	strikethrough?: boolean;
	/** @default true */
	bulletList?: boolean;
	/** @default true */
	orderedList?: boolean;
	/** @default true */
	clearFormatting?: boolean;
	/** @default true */
	links?: boolean;
	/** Tiptap extensions to add, or to replace built in ones with the same name. Read once on mount. */
	extensions?: Extensions;
	/** Searches people for `@` mentions when enabled at mount. */
	mentions?: (query: string) => Promise<RichTextMentionOption[]>;
	/** Content added to the end of the toolbar. */
	toolbarEnd?: JSX.Element;
	labelStart?: JSX.Element;
	labelEnd?: JSX.Element;
	/** Use `embedded` when the parent supplies a border and focus ring. @default "field" */
	appearance?: "field" | "embedded";
	/** A shorter writing area for comments and quick replies. */
	compact?: boolean;
	/** Applied to the field wrapper. */
	class?: string;
}

/**
 * A rich text editor with a formatting toolbar. Each formatting option can be
 * turned off, and `extensions` adds your own Tiptap extensions.
 *
 * @example
 * ```tsx
 * import { RichText } from "@lucidcms/admin/components";
 * import { useTranslation } from "@lucidcms/admin/hooks";
 *
 * const { t } = useTranslation();
 *
 * return (
 * 	<RichText
 * 		id="notes"
 * 		name="notes"
 * 		label={t("notes")}
 * 		value={notes()}
 * 		onChange={setNotes}
 * 		headings={false}
 * 	/>
 * );
 * ```
 */
const RichText: Component<RichTextProps> = (props) => {
	// ----------------------------------------
	// State & Hooks
	const ariaProps = omit(
		props,
		"id",
		"name",
		"value",
		"onChange",
		"label",
		"placeholder",
		"description",
		"errors",
		"required",
		"disabled",
		"headings",
		"bold",
		"italic",
		"underline",
		"strikethrough",
		"bulletList",
		"orderedList",
		"clearFormatting",
		"links",
		"extensions",
		"mentions",
		"toolbarEnd",
		"labelStart",
		"labelEnd",
		"appearance",
		"compact",
		"class",
	);

	const options = createMemo<RichTextOptions>(() => ({
		headings: props.headings,
		bold: props.bold,
		italic: props.italic,
		underline: props.underline,
		strikethrough: props.strikethrough,
		bulletList: props.bulletList,
		orderedList: props.orderedList,
		clearFormatting: props.clearFormatting,
		links: { external: props.links !== false, internal: false },
		referenceControls: false,
		fullscreen: false,
	}));

	//* mentions are set up once, at mount
	const mentionExtension =
		untrack(() => props.mentions) !== undefined
			? createMentionExtension(
					(query) => props.mentions?.(query) ?? Promise.resolve([]),
				)
			: undefined;

	const { editor, setContainer } = useEditor({
		get value() {
			return props.value ?? null;
		},
		onChange: (value) => props.onChange(value),
		get disabled() {
			return props.disabled;
		},
		get options() {
			return options();
		},
		get extensions() {
			return mentionExtension
				? [...(props.extensions ?? []), mentionExtension]
				: props.extensions;
		},
		//* the label and placeholder sit beside the editable area, so it is named directly
		get aria(): JSX.AriaAttributes {
			return {
				"aria-label": props.label || props.placeholder || props.name,
				"aria-required": props.required ? "true" : undefined,
				...ariaProps,
				...fieldFeedback(props),
			};
		},
		get compact() {
			return props.compact;
		},
	});

	// ----------------------------------------
	// Memos
	const showPlaceholder = createMemo(
		() => props.placeholder !== undefined && !richTextHasContent(props.value),
	);

	// ----------------------------------------
	// Render
	return (
		<Field.Root
			id={props.id}
			required={props.required}
			disabled={props.disabled}
			errors={props.errors}
			class={props.class}
		>
			<Field.Label start={props.labelStart} end={props.labelEnd}>
				{props.label}
			</Field.Label>
			<div
				data-rich-text
				class={classnames("relative overflow-hidden", {
					"rounded-md border bg-input focus-field":
						props.appearance !== "embedded",
					"field-border": !props.errors,
					"border-danger": props.errors,
					"cursor-not-allowed opacity-80 pointer-events-none": props.disabled,
				})}
			>
				<Show when={editor()}>
					{(instance) => (
						<Toolbar
							editor={instance()}
							disabled={props.disabled}
							options={options()}
							fullscreen={false}
							onFullscreenChange={() => {}}
							end={props.toolbarEnd}
						/>
					)}
				</Show>
				<div class="relative">
					<Show when={showPlaceholder()}>
						<div class="pointer-events-none absolute inset-x-3 top-3 z-10 text-sm text-muted wrap-anywhere pointer-coarse:text-base">
							{props.placeholder || T()("editor.rich.text.placeholder")}
						</div>
					</Show>
					{/* Firefox otherwise adds a tab stop on the scroller before the editable text. */}
					<div
						data-rich-text-control
						tabindex={
							props.appearance === "embedded" && !props.disabled
								? -1
								: undefined
						}
						class={
							props.appearance === "embedded"
								? "max-h-[min(15rem,32dvh)] short:max-h-[max(3rem,25dvh)] overflow-y-auto scrollbar"
								: undefined
						}
						data-owns-undo
						id={props.id}
						ref={setContainer}
					/>
				</div>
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

export default RichText;
