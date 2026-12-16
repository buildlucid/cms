import type { JSX } from "@solidjs/web";
import type { Editor } from "@tiptap/core";
import classNames from "classnames";
import {
	children,
	type Component,
	createMemo,
	createSignal,
	Show,
} from "solid-js";
import { hasRichTextInsertControls } from "../helpers";
import { getRichTextToolbarFeatures } from "../toolbar-features";
import type { RichTextOptions } from "../types";
import useLinkModal from "../useLinkModal";
import FormattingToolbar from "./FormattingToolbar";
import InsertControls from "./InsertControls";
import LinkModal from "./LinkModal";
import SelectionPill from "./SelectionPill";
import ToolbarControls from "./ToolbarControls";

const Toolbar: Component<{
	editor: Editor;
	disabled?: boolean;
	options?: RichTextOptions;
	fullscreen: boolean;
	onFullscreenChange: (fullscreen: boolean) => void;
	/** Rendered at the end of the toolbar row, after the built in controls. */
	end?: JSX.Element;
}> = (props) => {
	// ----------------------------------------
	// State & Hooks
	const [headingMenuOpen, setHeadingMenuOpen] = createSignal(false);
	const link = useLinkModal({
		editor: () => props.editor,
		options: () => props.options,
	});

	// ----------------------------------------
	// Memos
	const end = children(() => props.end);
	const features = createMemo(() => getRichTextToolbarFeatures(props.options));
	const hasInsertControls = createMemo(() =>
		hasRichTextInsertControls(props.options),
	);

	// ----------------------------------------
	// Render
	return (
		<>
			<Show when={features().size > 0 || hasInsertControls() || end()}>
				<FormattingToolbar
					editor={props.editor}
					shortcut={!props.disabled}
					class={classNames(
						"@container/formatting flex flex-wrap items-center gap-1.5 border-b border-border py-1.5",
						{
							"px-2": props.options?.appearance !== "seamless",
						},
					)}
				>
					<ToolbarControls
						editor={props.editor}
						features={features()}
						disabled={props.disabled}
						onOpenLinkModal={link.open}
					/>
					<InsertControls
						editor={props.editor}
						disabled={props.disabled}
						options={props.options}
						fullscreen={props.fullscreen}
						onFullscreenChange={props.onFullscreenChange}
					/>
					{end()}
				</FormattingToolbar>
			</Show>

			<Show when={features().size > 0}>
				<SelectionPill
					editor={props.editor}
					hidden={props.disabled || link.isOpen()}
					keepOpen={headingMenuOpen()}
					onDismiss={() => setHeadingMenuOpen(false)}
				>
					<ToolbarControls
						editor={props.editor}
						features={features()}
						disabled={props.disabled}
						onOpenLinkModal={link.open}
						headingMenuOpen={headingMenuOpen()}
						onHeadingOpenChange={setHeadingMenuOpen}
					/>
				</SelectionPill>
			</Show>

			<LinkModal
				state={link.state()}
				options={props.options}
				callbacks={link.callbacks}
			/>
		</>
	);
};

export default Toolbar;
