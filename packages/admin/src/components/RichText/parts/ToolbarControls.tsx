import type { Editor } from "@tiptap/core";
import {
	TbOutlineBold,
	TbOutlineCode,
	TbOutlineEraser,
	TbOutlineItalic,
	TbOutlineLink,
	TbOutlineList,
	TbOutlineListNumbers,
	TbOutlineStrikethrough,
	TbOutlineUnderline,
} from "solid-icons/tb";
import { type Component, Show } from "solid-js";
import { createEditorTransaction } from "solid-tiptap";
import T from "@/translations";
import type { RichTextToolbarFeature } from "../toolbar-features";
import HeadingMenu from "./HeadingMenu";
import ToolbarButton from "./ToolbarButton";

const ToolbarControls: Component<{
	editor: Editor;
	features: ReadonlySet<RichTextToolbarFeature | "code">;
	maxHeadingLevel?: number;
	disabled?: boolean;
	headingMenuOpen?: boolean;
	onHeadingOpenChange?: (open: boolean) => void;
	onOpenLinkModal: () => void;
}> = (props) => {
	// ----------------------------------------
	// State & Hooks
	//* Subscribe once to the editor. Only read formatting state for controls that are enabled.
	const active = createEditorTransaction(
		() => props.editor,
		(editor) => editor,
	);
	const chain = () => props.editor.chain().focus();

	// ----------------------------------------
	// Render
	return (
		<>
			<Show when={props.features.has("headings")}>
				<HeadingMenu
					editor={props.editor}
					disabled={props.disabled}
					maxLevel={props.maxHeadingLevel}
					open={props.headingMenuOpen}
					onOpenChange={props.onHeadingOpenChange}
				/>
			</Show>
			<div class="flex min-w-0 flex-wrap items-center gap-0.5 empty:hidden">
				<Show when={props.features.has("bold")}>
					<ToolbarButton
						pressed={active().isActive("bold")}
						onClick={() => chain().toggleBold().run()}
						disabled={props.disabled}
						title={T()("editor.rich.text.marks.bold")}
					>
						<TbOutlineBold size={14} />
					</ToolbarButton>
				</Show>

				<Show when={props.features.has("italic")}>
					<ToolbarButton
						pressed={active().isActive("italic")}
						onClick={() => chain().toggleItalic().run()}
						disabled={props.disabled}
						title={T()("editor.rich.text.marks.italic")}
					>
						<TbOutlineItalic size={14} />
					</ToolbarButton>
				</Show>

				<Show when={props.features.has("underline")}>
					<ToolbarButton
						pressed={active().isActive("underline")}
						onClick={() => chain().toggleUnderline().run()}
						disabled={props.disabled}
						title={T()("editor.rich.text.marks.underline")}
					>
						<TbOutlineUnderline size={14} />
					</ToolbarButton>
				</Show>

				<Show when={props.features.has("strikethrough")}>
					<ToolbarButton
						pressed={active().isActive("strike")}
						onClick={() => chain().toggleStrike().run()}
						disabled={props.disabled}
						title={T()("editor.rich.text.marks.strikethrough")}
					>
						<TbOutlineStrikethrough size={14} />
					</ToolbarButton>
				</Show>

				<Show when={props.features.has("code")}>
					<ToolbarButton
						pressed={active().isActive("code")}
						onClick={() => chain().toggleCode().run()}
						disabled={props.disabled}
						title={T()("editor.rich.text.marks.code")}
					>
						<TbOutlineCode size={14} />
					</ToolbarButton>
				</Show>
			</div>
			<div class="flex min-w-0 flex-wrap items-center gap-0.5 empty:hidden">
				<Show when={props.features.has("orderedList")}>
					<ToolbarButton
						pressed={active().isActive("orderedList")}
						onClick={() => chain().toggleOrderedList().run()}
						disabled={props.disabled}
						title={T()("editor.rich.text.lists.ordered")}
					>
						<TbOutlineListNumbers size={14} />
					</ToolbarButton>
				</Show>

				<Show when={props.features.has("bulletList")}>
					<ToolbarButton
						pressed={active().isActive("bulletList")}
						onClick={() => chain().toggleBulletList().run()}
						disabled={props.disabled}
						title={T()("editor.rich.text.lists.bullet")}
					>
						<TbOutlineList size={14} />
					</ToolbarButton>
				</Show>
			</div>
			<div class="flex min-w-0 flex-wrap items-center gap-0.5 empty:hidden">
				<Show when={props.features.has("link")}>
					<ToolbarButton
						active={active().isActive("link")}
						onClick={props.onOpenLinkModal}
						disabled={props.disabled}
						title={
							active().isActive("link")
								? T()("editor.rich.text.link.edit")
								: T()("editor.rich.text.link.add")
						}
					>
						<TbOutlineLink size={14} />
					</ToolbarButton>
				</Show>
				<Show when={props.features.has("clearFormatting")}>
					<ToolbarButton
						onClick={() => chain().clearNodes().unsetAllMarks().run()}
						disabled={props.disabled}
						title={T()("editor.rich.text.formatting.clear")}
					>
						<TbOutlineEraser size={14} />
					</ToolbarButton>
				</Show>
			</div>
		</>
	);
};
export default ToolbarControls;
