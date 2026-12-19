import { dynamic, type JSX } from "@solidjs/web";
import type { AgentConversation } from "@types";
import classnames from "classnames";
import { TbOutlineCaretRight } from "solid-icons/tb";
import { type Component, Show } from "solid-js";
import Pill from "@/components/Pill/Pill";
import T from "@/translations";
import { getAgentLabel } from "@/utils/agent-access";

/**
 * Keeps chat actions visible while scrolling. Panel mode omits the agent name and links the title
 * to the full chat. A sub-agent's chat leads with the chat that started it.
 */
const AgentChatHeader: Component<{
	conversation?: AgentConversation;
	/** The chat that started this one, when it is a sub-agent's. Shows as loading until given. */
	parent?: Pick<AgentConversation, "id" | "title">;
	/** Shown when there is no chat to load, eg. before a new one starts. Otherwise a missing chat shows as loading. */
	emptyTitle?: string;
	/** The panel sits beside a page's own heading, so it uses a smaller inset and a second-level heading. @default "page" */
	variant?: "page" | "panel";
	actions: JSX.Element;
}> = (props) => {
	// ----------------------------------------
	// Render
	return (
		<header
			class={classnames(
				"@container/chat-heading flex shrink-0 items-center justify-between gap-3 border-b border-border px-4 py-3 short:py-1.5",
				{ "md:px-6": props.variant !== "panel" },
			)}
		>
			<Show
				when={props.conversation}
				fallback={
					<Show
						when={props.emptyTitle}
						fallback={<span class="skeleton block h-5 w-48" />}
					>
						{(title) => {
							const Heading = dynamic(() =>
								props.variant === "panel" ? "h2" : "h1",
							);
							return (
								<Heading class="min-w-0 truncate text-sm font-medium text-title">
									{title()}
								</Heading>
							);
						}}
					</Show>
				}
			>
				{(conversation) => (
					<div class="flex min-w-0 flex-1 flex-col items-start gap-1.5 @md/chat-heading:flex-row @md/chat-heading:items-center @md/chat-heading:gap-2.5">
						<div class="flex min-w-0 max-w-full items-center gap-2 empty:hidden @md/chat-heading:max-w-1/2">
							<Show when={props.variant !== "panel"}>
								<Pill
									size="sm"
									variant="neutral"
									class="min-w-0"
									tooltip={getAgentLabel(conversation().agentKey)}
								>
									<span class="truncate">
										{getAgentLabel(conversation().agentKey)}
									</span>
								</Pill>
							</Show>
							<Show when={conversation().routineId}>
								<Pill
									size="sm"
									variant="primary-subtle"
									class="shrink-0 lg:hidden"
								>
									{T()("agent.routine.run")}
								</Pill>
							</Show>
							<Show
								when={
									props.variant !== "panel" &&
									conversation().parentConversationId
								}
							>
								{(parentId) => (
									<span class="flex min-w-0 shrink items-center gap-1.5">
										<Show
											when={props.parent?.id === parentId() && props.parent}
											fallback={<span class="skeleton block h-4 w-24" />}
										>
											{(parent) => (
												<a
													href={`/admin/agent/chats/${parent().id}`}
													title={parent().title}
													class="inline-block min-h-6 max-w-48 truncate rounded-sm text-sm leading-6 text-body transition-colors hover:text-title focus-ring"
												>
													{parent().title}
												</a>
											)}
										</Show>
										<TbOutlineCaretRight
											class="shrink-0 text-sm text-icon rtl:rotate-180"
											aria-hidden="true"
										/>
									</span>
								)}
							</Show>
						</div>
						<Show
							when={props.variant === "panel"}
							fallback={
								<h1
									title={conversation().title}
									class="line-clamp-2 short:line-clamp-1 min-w-0 max-w-full wrap-anywhere text-base font-semibold text-title"
								>
									{conversation().title}
								</h1>
							}
						>
							<h2 class="min-w-0 max-w-full truncate text-sm font-medium text-title">
								<a
									href={`/admin/agent/chats/${conversation().id}`}
									title={T()("agent.panel.expand")}
									class="block truncate rounded-sm text-sm font-medium text-title transition-colors hover:text-primary-hover focus-ring-inset"
								>
									{conversation().title}
									<span class="sr-only"> {T()("agent.panel.expand")}</span>
								</a>
							</h2>
						</Show>
					</div>
				)}
			</Show>
			<div class="flex shrink-0 items-center gap-2">{props.actions}</div>
		</header>
	);
};

export default AgentChatHeader;
