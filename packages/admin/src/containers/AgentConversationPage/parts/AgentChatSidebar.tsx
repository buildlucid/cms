import type { AgentConversation, AgentRoutine } from "@types";
import { type Component, Show } from "solid-js";
import AgentDetailsDialog from "@/components/AgentDetailsDialog/AgentDetailsDialog";
import AgentToolPanel from "@/components/AgentToolPanel/AgentToolPanel";
import type { AgentChatView } from "@/hooks/useAgentChatView/useAgentChatView";
import T from "@/translations";
import AgentChatDetailsCard from "./AgentChatDetailsCard";
import AgentRoutineCard from "./AgentRoutineCard";

/** On narrow screens the active card opens over the chat. Transcript rows portal their panels through the same ref. */
const AgentChatSidebar: Component<{
	ref: (element: HTMLElement) => void;
	conversation: AgentConversation;
	routine?: AgentRoutine;
	detailsOpen: boolean;
	compact: boolean;
	view: AgentChatView;
	onRoutineRun: (runId: string) => void;
	onRoutineRuns: () => void;
	onRoutineOpen: () => void;
	onRoutineClose: () => void;
	onDetailsClose: () => void;
}> = (props) => {
	// ----------------------------------------
	// Render
	const cards = () => (
		<>
			<Show when={props.routine}>
				{(routine) => (
					<AgentRoutineCard
						routine={routine()}
						conversation={props.conversation}
						onSelectRun={props.onRoutineRun}
						onRuns={props.onRoutineRuns}
						onOpen={props.onRoutineOpen}
						onClose={props.onRoutineClose}
					/>
				)}
			</Show>
			<Show when={props.detailsOpen}>
				<AgentChatDetailsCard
					conversation={props.conversation}
					onClose={props.onDetailsClose}
				/>
			</Show>
		</>
	);
	return (
		<Show
			when={!props.compact}
			fallback={
				<AgentDetailsDialog
					ref={props.ref}
					view={props.view}
					conversationId={props.conversation.id}
					card={
						props.routine
							? {
									label: T()("agent.routine.label"),
									onClose: props.onRoutineClose,
								}
							: props.detailsOpen
								? {
										label: T()("agent.chat.details.title"),
										onClose: props.onDetailsClose,
									}
								: undefined
					}
				>
					{cards()}
				</AgentDetailsDialog>
			}
		>
			<div
				ref={props.ref}
				class="absolute top-0 inset-e-0 z-20 flex max-h-full w-96 flex-col gap-4 overflow-x-hidden overflow-y-auto p-4 scrollbar"
			>
				{cards()}
				<Show when={props.view.selectedTool()}>
					{(tool) => (
						<AgentToolPanel
							conversationId={props.conversation.id}
							messageId={tool().messageId}
							part={tool().part}
							retried={props.view.retriedTools().has(tool().part.id)}
							onClose={() => props.view.setSelectedId(undefined)}
						/>
					)}
				</Show>
			</div>
		</Show>
	);
};

export default AgentChatSidebar;
