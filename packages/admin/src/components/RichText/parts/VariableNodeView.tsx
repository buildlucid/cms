import type { FieldError } from "@types";
import classNames from "classnames";
import { TbOutlineAlertTriangle } from "solid-icons/tb";
import { type Accessor, type Component, createMemo, Show } from "solid-js";
import T from "@/translations";
import { resolveFieldErrorMessage } from "@/utils/error-helpers";
import { isRichTextUserVariableField } from "../helpers";
import type {
	RichTextOptions,
	RichTextVariableReference,
	RichTextVariableSelection,
} from "../types";

export interface VariableNodeViewProps {
	source: unknown;
	collectionKey: unknown;
	documentId: unknown;
	userId: unknown;
	fieldKey: unknown;
	value: string;
	available: boolean;
	errors: Accessor<FieldError[]>;
	isEditable: () => boolean;
	getPos: () => number | undefined;
	setSelection: (
		position: number,
		selection: RichTextVariableSelection,
	) => void;
	selectVariable?: NonNullable<RichTextOptions["callbacks"]>["selectVariable"];
}

const VariableNodeView: Component<VariableNodeViewProps> = (props) => {
	// -------------------------------
	// Memos
	const hasErrors = createMemo(() => props.errors().length > 0);
	const errorMessage = createMemo(() => {
		const message = props.errors()[0]?.message;
		return message ? resolveFieldErrorMessage(message) : undefined;
	});
	const currentReference = createMemo<RichTextVariableReference | undefined>(
		() => {
			if (
				props.source === "document" &&
				typeof props.collectionKey === "string" &&
				typeof props.documentId === "number" &&
				typeof props.fieldKey === "string"
			) {
				return {
					source: props.source,
					collectionKey: props.collectionKey,
					documentId: props.documentId,
					fieldKey: props.fieldKey,
				};
			}
			if (
				props.source === "user" &&
				typeof props.userId === "number" &&
				isRichTextUserVariableField(props.fieldKey)
			) {
				return {
					source: props.source,
					userId: props.userId,
					fieldKey: props.fieldKey,
				};
			}
			return undefined;
		},
	);

	// -------------------------------
	// Functions
	const editVariable = (event: MouseEvent) => {
		event.preventDefault();
		event.stopPropagation();
		const current = currentReference();
		if (!props.isEditable() || !current) return;
		const position = props.getPos();
		if (typeof position !== "number") return;

		props.selectVariable?.({
			current,
			onSelect: (selection) => props.setSelection(position, selection),
		});
	};

	// -------------------------------
	// Render
	return (
		<span
			contenteditable="false"
			class={classNames(
				"my-0.5 inline-flex max-w-full select-none items-center gap-1 rounded-full border pe-0.5 ps-2 align-baseline text-sm",
				{
					"border-primary-low-border bg-primary-low text-primary-low-foreground":
						props.available && !hasErrors(),
					"border-danger-low-border bg-danger-low text-danger-low-foreground":
						!props.available || hasErrors(),
				},
			)}
			data-lucid-rich-text-variable=""
			title={errorMessage()}
		>
			<Show when={hasErrors()}>
				<TbOutlineAlertTriangle size={14} class="shrink-0" />
			</Show>
			<span class="truncate text-current" title={props.value}>
				{props.value ||
					String(
						props.fieldKey ?? T()("editor.rich.text.variable.unavailable"),
					)}
			</span>
			<Show when={props.isEditable()}>
				<button
					type="button"
					class="min-h-6 shrink-0 cursor-pointer select-none rounded-full px-2 text-xs font-medium text-current hover:bg-current/10 focus-ring-inset pointer-coarse:min-h-8"
					onClick={editVariable}
					aria-label={T()("editor.rich.text.variable.edit")}
				>
					{T()("common.edit")}
				</button>
			</Show>
		</span>
	);
};

export default VariableNodeView;
