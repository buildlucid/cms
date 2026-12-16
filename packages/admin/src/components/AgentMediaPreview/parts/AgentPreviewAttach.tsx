import type { Media } from "@types";
import { TbOutlineCheck, TbOutlinePlus } from "solid-icons/tb";
import { type Component, createMemo, Show } from "solid-js";
import { useAgentTranscript } from "@/components/AgentTranscriptRow/AgentTranscriptContext";
import Button from "@/components/Button/Button";
import T from "@/translations";
import { mediaLabel } from "../helpers";

const AgentPreviewAttach: Component<{
	media: Media;
}> = (props) => {
	// ----------------------------------------
	// State & Hooks
	const transcript = useAgentTranscript();

	// ----------------------------------------
	// Memos
	const attachments = createMemo(() => transcript?.mediaAttachments());
	const attached = createMemo(
		() => attachments()?.isAttached(props.media.id) === true,
	);

	// ----------------------------------------
	// Render
	return (
		<Show when={attachments()?.canAttach(props.media)}>
			<Button
				size="xs"
				shape="circle"
				variant={attached() ? "primary" : "outline"}
				class={attached() ? undefined : "reveal-actions"}
				aria-pressed={attached() ? "true" : "false"}
				tooltip={T()(
					attached() ? "agent.preview.detach" : "agent.preview.attach",
					{ name: mediaLabel(props.media) },
				)}
				onClick={() => attachments()?.toggle(props.media)}
			>
				<Show when={attached()} fallback={<TbOutlinePlus size={14} />}>
					<TbOutlineCheck size={14} />
				</Show>
			</Button>
		</Show>
	);
};

export default AgentPreviewAttach;
