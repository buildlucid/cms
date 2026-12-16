import type { Editor } from "@tiptap/core";
import { TbOutlineChevronDown, TbOutlinePilcrow } from "solid-icons/tb";
import { type Component, createMemo, For, Show } from "solid-js";
import { createEditorTransaction } from "solid-tiptap";
import Menu from "@/components/Menu/Menu";
import T from "@/translations";

const levels = [0, 1, 2, 3, 4, 5, 6] as const;

const HeadingMenu: Component<{
	editor: Editor;
	disabled?: boolean;
	maxLevel?: number;
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
}> = (props) => {
	// ----------------------------------------
	// State & Hooks
	const heading = createEditorTransaction(
		() => props.editor,
		(editor) =>
			levels.find(
				(level) => level > 0 && editor.isActive("heading", { level }),
			) ?? 0,
	);

	// ----------------------------------------
	// Memos
	const options = createMemo(() =>
		levels
			.filter((level) => level <= (props.maxLevel ?? 6))
			.map((level) => ({
				level,
				label: level
					? T()(`editor.rich.text.headings.${level}`)
					: T()("editor.rich.text.blocks.normal"),
			})),
	);
	const activeLabel = createMemo(() => options()[heading()]?.label);

	// ----------------------------------------
	// Functions
	const setHeading = (level: (typeof levels)[number]) => {
		const chain = props.editor.chain().focus();
		if (level === 0) chain.setParagraph().run();
		else chain.setHeading({ level }).run();
	};

	// ----------------------------------------
	// Render
	return (
		<Menu.Root open={props.open} onOpenChange={props.onOpenChange}>
			<Menu.Trigger
				class="rich-text-control w-23 min-w-0 justify-between gap-1 px-2 text-xs font-medium @max-[15.5rem]/formatting:w-12 @max-[15.5rem]/formatting:px-1.5"
				data-active={heading() ? "" : undefined}
				aria-label={activeLabel()}
				onMouseDown={(event) => event.preventDefault()}
				disabled={props.disabled}
			>
				<span class="truncate @max-[15.5rem]/formatting:hidden">
					{activeLabel()}
				</span>
				<span class="hidden @max-[15.5rem]/formatting:flex" aria-hidden="true">
					<Show when={heading()} fallback={<TbOutlinePilcrow size={14} />}>
						H{heading()}
					</Show>
				</span>
				<TbOutlineChevronDown size={12} class="shrink-0" aria-hidden="true" />
			</Menu.Trigger>
			<Menu.Content>
				<For each={options()}>
					{(option) => (
						<Menu.Item
							selected={heading() === option.level}
							onSelect={() => setHeading(option.level)}
						>
							{option.label}
						</Menu.Item>
					)}
				</For>
			</Menu.Content>
		</Menu.Root>
	);
};
export default HeadingMenu;
