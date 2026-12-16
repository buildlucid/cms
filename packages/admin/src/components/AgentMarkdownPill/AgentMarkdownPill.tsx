import type { Editor } from "@tiptap/core";
import { type Component, createSignal } from "solid-js";
import LinkModal from "@/components/RichText/parts/LinkModal";
import SelectionPill from "@/components/RichText/parts/SelectionPill";
import ToolbarControls from "@/components/RichText/parts/ToolbarControls";
import useLinkModal from "@/components/RichText/useLinkModal";

const features = new Set([
	"headings",
	"bold",
	"italic",
	"code",
	"orderedList",
	"bulletList",
	"link",
	"clearFormatting",
] as const);

/**
 * The selection pill for the agent's Markdown editors: the chat box and routine
 * instructions. It keeps to a few controls, as other formatting has Markdown
 * shortcuts such as `> ` and `~~`.
 */
const AgentMarkdownPill: Component<{
	editor: Editor;
}> = (props) => {
	// ----------------------------------------
	// State & Hooks
	const [headingMenuOpen, setHeadingMenuOpen] = createSignal(false);
	const link = useLinkModal({ editor: () => props.editor });

	// ----------------------------------------
	// Render
	return (
		<>
			<SelectionPill
				shortcut
				editor={props.editor}
				hidden={link.isOpen()}
				keepOpen={headingMenuOpen()}
				onDismiss={() => setHeadingMenuOpen(false)}
			>
				{/* The Markdown schema supports headings up to level four. */}
				<ToolbarControls
					editor={props.editor}
					features={features}
					maxHeadingLevel={4}
					headingMenuOpen={headingMenuOpen()}
					onHeadingOpenChange={setHeadingMenuOpen}
					onOpenLinkModal={link.open}
				/>
			</SelectionPill>
			<LinkModal
				state={link.state()}
				newTab={false}
				callbacks={link.callbacks}
			/>
		</>
	);
};

export default AgentMarkdownPill;
