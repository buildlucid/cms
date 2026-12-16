import classnames from "classnames";
import { TbOutlineArrowRight } from "solid-icons/tb";
import { type Component, createMemo, For, Show } from "solid-js";
import StatusIndicator from "@/components/StatusIndicator/StatusIndicator";
import useGetConversations from "@/services/api/agent/useGetConversations";
import T from "@/translations";
import dateHelpers from "@/utils/date-helpers";

/** The reader's chats that are waiting for an answer, newest first. */
const AgentWaitingChats: Component<{
	/** Narrows the list to one agent when the reader can use several. */
	agentKey?: string;
	class?: string;
}> = (props) => {
	// ----------------------------------------
	// Queries
	const waiting = useGetConversations({
		queryParams: {
			//* a chat waiting on its sub-agents needs nothing from the person yet
			filters: {
				status: "waiting",
				waitingFor: "person",
				agentKey: () => props.agentKey,
			},
			perPage: 3,
		},
	});

	// ----------------------------------------
	// Memos
	const conversations = createMemo(() => waiting.data?.data ?? []);
	const total = createMemo(
		() => waiting.data?.pagination?.total ?? conversations().length,
	);
	const historyHref = createMemo(() => {
		const params = new URLSearchParams({ "filter[status]": "waiting" });
		if (props.agentKey) params.set("filter[agentKey]", props.agentKey);
		return `/admin/agent/history?${params}`;
	});

	// ----------------------------------------
	// Render
	return (
		<Show when={conversations().length > 0}>
			<section
				class={classnames(
					"flex flex-col gap-1 motion-safe:animate-fade-in",
					props.class,
				)}
				aria-labelledby="agent-waiting"
			>
				<div class="flex items-center justify-between gap-3 px-1">
					<h2
						id="agent-waiting"
						class="flex items-center gap-2 text-ui font-medium text-body"
					>
						{T()("agent.home.waiting")}
						<span class="rounded-full bg-warning-low px-1.5 text-2xs leading-4 tabular-nums text-warning-low-foreground">
							{total()}
						</span>
					</h2>
					<a
						href={historyHref()}
						class="group flex min-h-7 items-center gap-1.5 rounded-md px-1 text-ui text-muted transition-colors hover:text-body focus-ring"
					>
						{T()("agent.home.waiting.all")}
						<TbOutlineArrowRight
							size={12}
							class="motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5 rtl:rotate-180 motion-safe:rtl:group-hover:-translate-x-0.5"
						/>
					</a>
				</div>
				<ul class="flex flex-col">
					<For each={conversations()}>
						{(conversation) => (
							<li>
								<a
									href={`/admin/agent/chats/${conversation.id}`}
									class="group -mx-1 flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm transition-colors hover:bg-card-hover focus-ring"
								>
									<StatusIndicator size="xs" variant="warning" />
									<span class="min-w-0 grow truncate text-body transition-colors group-hover:text-title">
										{conversation.title}
									</span>
									<Show when={conversation.updatedAt}>
										{(updatedAt) => (
											<time
												datetime={updatedAt()}
												class="shrink-0 text-xs text-muted"
											>
												{dateHelpers.formatTimestamp(updatedAt())}
											</time>
										)}
									</Show>
								</a>
							</li>
						)}
					</For>
				</ul>
			</section>
		</Show>
	);
};

export default AgentWaitingChats;
