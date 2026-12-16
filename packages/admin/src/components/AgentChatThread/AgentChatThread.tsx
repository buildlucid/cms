import type { JSX } from "@solidjs/web";
import type { AgentRoutine } from "@types";
import classnames from "classnames";
import { TbOutlineArrowDown, TbOutlineMessageCircle } from "solid-icons/tb";
import {
	type Component,
	createMemo,
	createSignal,
	Match,
	Show,
	Switch,
} from "solid-js";
import AgentChatComposer from "@/components/AgentChatComposer/AgentChatComposer";
import AgentChatTranscript from "@/components/AgentChatTranscript/AgentChatTranscript";
import AgentTranscriptSkeleton from "@/components/AgentTranscriptSkeleton/AgentTranscriptSkeleton";
import BranchAgentConversationModal from "@/components/BranchAgentConversationModal/BranchAgentConversationModal";
import Button from "@/components/Button/Button";
import EmptyState from "@/components/EmptyState/EmptyState";
import ErrorState from "@/components/ErrorState/ErrorState";
import Spinner from "@/components/Spinner/Spinner";
import type { AgentChat } from "@/hooks/useAgentChat/useAgentChat";
import type { AgentChatView } from "@/hooks/useAgentChatView/useAgentChatView";
import type { useChatScroll } from "@/hooks/useChatScroll/useChatScroll";
import T from "@/translations";
import { getAgentAccess } from "@/utils/agent-access";
import AgentChatTimeline from "./parts/AgentChatTimeline";

const stateClass = "min-h-24 grow overflow-y-auto scrollbar short:min-h-12";

/** Scrollable chat messages shared by the chat page and agent panel. */
const AgentChatThread: Component<{
	chat: AgentChat;
	view: AgentChatView;
	scroll: ReturnType<typeof useChatScroll>;
	conversationId: string;
	variant: "page" | "panel";
	routine?: AgentRoutine;
	/** Offered when the chat can't be loaded, eg. a link to a new chat. */
	missingAction: JSX.Element;
	onEditRoutineConfirmations?: () => void;
	/** Opens the new branch using its conversation ID. */
	onBranched: (conversationId: string) => void;
}> = (props) => {
	// ----------------------------------------
	// State & Hooks
	const [attached, setAttached] = createSignal(false);
	const [branchFrom, setBranchFrom] = createSignal<string>();
	const [branchOpen, setBranchOpen] = createSignal(false);

	// ----------------------------------------
	// Memos
	//* sub-agent chats only take steering while they run, so they can't be retried or branched
	const subagent = createMemo(() => props.chat.parentId() !== undefined);
	//* Only a saved, idle conversation is empty. The first message can already be streaming while history loads.
	const empty = createMemo(() => {
		const chat = props.chat;
		const conversation = chat.data();
		return (
			chat.history.isSuccess &&
			conversation &&
			!conversation.latestRun &&
			chat.messages.length === 0 &&
			chat.inputs.length === 0 &&
			!chat.working() &&
			!chat.error()
		);
	});
	const canBranch = createMemo(
		() =>
			!subagent() &&
			getAgentAccess().chat.some(
				(agent) => agent.key === props.chat.data()?.agentKey,
			),
	);

	// ----------------------------------------
	// Render
	return (
		<div class="flex min-h-0 grow flex-col overflow-y-auto scrollbar">
			<Switch>
				<Match when={props.chat.conversation.isError}>
					<ErrorState
						class={stateClass}
						title={T()("agent.chat.missing.title")}
						description={T()("agent.chat.missing.description")}
						actions={props.missingAction}
					/>
				</Match>
				<Match when={props.chat.history.isError}>
					<ErrorState
						class={stateClass}
						description={T()("agent.chat.history.error")}
						actions={
							<Button
								size="sm"
								variant="outline"
								onClick={() => props.chat.history.refetch()}
							>
								{T()("common.try.again")}
							</Button>
						}
					/>
				</Match>
				<Match when={props.chat.history.isLoading}>
					{/* Match the transcript padding to avoid a layout shift. */}
					<div class="min-h-0 grow overflow-hidden">
						<div
							class={classnames(
								"w-full px-4 pb-10",
								props.variant === "page"
									? "mx-auto max-w-3xl pt-8 md:px-6 short:pt-4"
									: "pt-6",
							)}
						>
							<AgentTranscriptSkeleton />
						</div>
					</div>
				</Match>
				<Match when={empty()}>
					<EmptyState
						class={stateClass}
						icon={<TbOutlineMessageCircle />}
						title={T()("agent.chat.empty")}
					/>
				</Match>
				<Match when={true}>
					<div class="@container relative flex min-h-24 grow flex-col short:min-h-10">
						<div
							ref={props.scroll.setViewport}
							class="min-h-0 grow overflow-y-auto scrollbar [overflow-anchor:none]"
						>
							<div ref={props.scroll.setSentinel} aria-hidden="true" />
							<div
								ref={props.scroll.setContent}
								class={classnames(
									"flex w-full flex-col gap-6 px-4 short:pb-4",
									props.variant === "page"
										? "mx-auto max-w-3xl pt-8 md:px-6 short:pt-4"
										: "pt-6",
									attached() ? "pb-32" : "pb-10",
								)}
							>
								<AgentChatTranscript
									chat={props.chat}
									referenceDetails={props.view.referenceDetails()}
									selectedToolId={props.view.selectedId()}
									retriedToolIds={props.view.retriedTools()}
									onSelectTool={props.view.selectTool}
									onRespond={props.view.respond}
									canRetry={!props.view.unavailable() && !subagent()}
									onBranch={
										canBranch()
											? (messageId) => {
													setBranchFrom(messageId);
													setBranchOpen(true);
												}
											: undefined
									}
								/>
							</div>
						</div>
						<div
							aria-hidden="true"
							class={classnames(
								"pointer-events-none absolute inset-x-0 -bottom-2.5 bg-linear-to-t from-background to-transparent short:h-6",
								attached() ? "h-18" : "h-10.5",
							)}
						/>
						<div
							aria-hidden="true"
							class="pointer-events-none absolute inset-x-0 top-0 h-8 short:h-4 bg-linear-to-b from-background to-transparent"
						/>
						<AgentChatTimeline
							messages={props.chat.messages}
							viewport={props.scroll.viewport()}
							onSelect={props.scroll.scrollToMessage}
						/>
						<Show when={props.scroll.loadingEarlier()}>
							<div class="pointer-events-none absolute inset-x-0 top-3 flex justify-center">
								<Spinner size="sm" variant="subtle" />
							</div>
						</Show>
						<Show when={!props.scroll.following()}>
							<div
								class={classnames(
									"absolute start-1/2 -translate-x-1/2 rounded-full shadow-floating short:bottom-1",
									attached() ? "bottom-32" : "bottom-3",
								)}
							>
								<Button
									variant="secondary"
									size="xs"
									shape="circle"
									class="group"
									aria-label={T()("agent.chat.latest")}
									tooltip={T()("agent.chat.latest")}
									onClick={() => props.scroll.scrollToEnd("smooth")}
								>
									<Show
										when={
											props.chat.working() && !props.chat.pendingInteraction()
										}
										fallback={<TbOutlineArrowDown size={12} />}
									>
										<Spinner
											size="sm"
											variant="secondary"
											class="group-hover:hidden group-focus-visible:hidden"
										/>
										<TbOutlineArrowDown
											size={12}
											class="hidden group-hover:block group-focus-visible:block"
										/>
									</Show>
								</Button>
							</div>
						</Show>
					</div>
				</Match>
			</Switch>
			<Show when={!props.chat.conversation.isError}>
				<div
					class={classnames(
						"relative w-full shrink-0",
						props.variant === "page"
							? "mx-auto max-w-3xl px-4 pb-4 md:px-6 md:pb-6 short:pb-2"
							: "px-3 pb-3",
					)}
				>
					<div class={classnames({ "-mx-2.5": props.variant === "page" })}>
						<AgentChatComposer
							chat={props.chat}
							conversationId={props.conversationId}
							agent={props.view.agent()}
							routine={props.routine}
							referenceDetails={props.view.referenceDetails()}
							ref={props.view.setComposer}
							onAttachedChange={setAttached}
							onReferencesChange={props.view.onReferencesChange}
							onRespond={props.view.respond}
							onSend={() => props.scroll.scrollToEnd("smooth")}
							onEditRoutineConfirmations={props.onEditRoutineConfirmations}
							//* the panel is narrow, so its toolbar keeps to the controls
							capabilityHints={props.variant === "page"}
						/>
					</div>
				</div>
			</Show>
			<BranchAgentConversationModal
				id={() => props.conversationId}
				messageId={branchFrom}
				state={{ open: branchOpen(), setOpen: setBranchOpen }}
				onBranched={props.onBranched}
			/>
		</div>
	);
};

export default AgentChatThread;
