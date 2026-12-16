import { Dynamic } from "@solidjs/web";
import type { Agent, AgentScreen } from "@types";
import type { IconTypes } from "solid-icons";
import {
	TbOutlineCloudUpload,
	TbOutlineFileText,
	TbOutlineGitPullRequest,
	TbOutlineHistory,
	TbOutlinePackages,
	TbOutlinePhotoVideo,
} from "solid-icons/tb";
import { type Component, createMemo, Show } from "solid-js";
import HelpTip from "@/components/HelpTip/HelpTip";
import T from "@/translations";

//* list screens share their navigation link's icon
const icons = {
	document: TbOutlineFileText,
	request: TbOutlineGitPullRequest,
	documents: TbOutlinePackages,
	media: TbOutlinePhotoVideo,
	requests: TbOutlineGitPullRequest,
	review: TbOutlineCloudUpload,
	history: TbOutlineHistory,
} satisfies Record<AgentScreen["type"], IconTypes>;

/** Shows a message's admin screen as a composer pill or sent-message icon, with a tooltip explaining the agent's access. */
const AgentScreenBadge: Component<{
	screen: AgentScreen;
	variant: "pill" | "icon";
	/** The agent's builder tools, which decide what the pill says it can do with a document. */
	builder?: Agent["features"]["builder"];
}> = (props) => {
	// ----------------------------------------
	// Memos
	const label = createMemo(() =>
		T()(
			props.variant === "pill"
				? "agent.screen.label"
				: "agent.screen.sent.from",
			{ name: props.screen.label },
		),
	);
	//* sent messages only say where the person was, as the agent's tools may have changed since
	const hint = createMemo(() => {
		const isDocument = props.screen.type === "document";
		if (props.variant === "icon") {
			return T()(
				isDocument
					? "agent.screen.sent.hint.document"
					: "agent.screen.sent.hint",
			);
		}
		if (!isDocument || !props.builder?.read) {
			return T()("agent.screen.hint");
		}
		return T()(
			props.builder.edit
				? "agent.screen.hint.document.edit"
				: "agent.screen.hint.document",
		);
	});

	// ----------------------------------------
	// Render
	return (
		<HelpTip variant={props.variant} label={label()} copy={hint()}>
			<Dynamic
				component={icons[props.screen.type]}
				size={props.variant === "pill" ? 12 : 14}
				class="shrink-0"
				aria-hidden="true"
			/>
			<Show when={props.variant === "pill"}>
				<span class="truncate">{label()}</span>
			</Show>
		</HelpTip>
	);
};

export default AgentScreenBadge;
