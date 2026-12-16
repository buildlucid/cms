import { type Component, createEffect, For, Show } from "solid-js";
import HomeCard from "@/components/HomeCard/HomeCard";
import HomeCardItem from "@/components/HomeCardItem/HomeCardItem";
import type { HomeWidgetSize } from "@/components/HomeWidgets/types";
import Pill from "@/components/Pill/Pill";
import QueryBoundary from "@/components/QueryBoundary/QueryBoundary";
import SkeletonListItems from "@/components/SkeletonListItems/SkeletonListItems";
import StateNote from "@/components/StateNote/StateNote";
import StatusIndicator from "@/components/StatusIndicator/StatusIndicator";
import useGetConversations from "@/services/api/agent/useGetConversations";
import T from "@/translations";
import { getAgentLabel } from "@/utils/agent-access";
import { getAgentRunDisplay, isRunBusy } from "@/utils/agent-chat";
import dateHelpers from "@/utils/date-helpers";
import homeMemory from "@/utils/home-memory";

const widgetKey = "lucid.agentActivity";

/** Shows recent chats and labels only runs waiting on the user. */
const AgentActivityWidget: Component<{ size: HomeWidgetSize }> = () => {
	// ----------------------------------------
	// State & Hooks
	const loadingCount = homeMemory.rows(widgetKey);

	// ----------------------------------------
	// Queries
	const conversations = useGetConversations({
		queryParams: { perPage: 6 },
	});

	// ----------------------------------------
	// Effects
	createEffect(
		() =>
			conversations.isSuccess ? conversations.data.data.length : undefined,
		(count) => {
			if (count !== undefined) homeMemory.rememberRows(widgetKey, count);
		},
	);

	// ----------------------------------------
	// Render
	return (
		<HomeCard
			title={T()("home.widget.agent.label")}
			href="/admin/agent/history"
		>
			<QueryBoundary
				appearance="inline"
				loading={conversations.isLoading}
				loadingFallback={
					<ul>
						<SkeletonListItems count={loadingCount} lines={2} />
					</ul>
				}
				error={conversations.isLoadingError}
				onRetry={() => void conversations.refetch()}
				empty={conversations.data?.data.length === 0}
				emptyFallback={<StateNote>{T()("agent.panel.recent.empty")}</StateNote>}
			>
				<ul class="flex flex-col">
					<For each={conversations.data?.data}>
						{(conversation) => {
							const display = () =>
								conversation.latestRun
									? getAgentRunDisplay(
											conversation.latestRun.status,
											conversation.latestRun.outcome,
											conversation.latestRun.waitingFor,
										)
									: undefined;

							return (
								<li>
									<HomeCardItem
										href={`/admin/agent/chats/${conversation.id}`}
										title={conversation.title}
										description={[
											getAgentLabel(conversation.agentKey),
											conversation.routineId
												? T()("agent.routine.run")
												: undefined,
										]
											.filter(Boolean)
											.join(" · ")}
										icon={
											<StatusIndicator
												variant={display()?.variant ?? "neutral-subtle"}
												label={display()?.label}
												class={
													isRunBusy(conversation.latestRun)
														? "animate-pulse"
														: undefined
												}
											/>
										}
										meta={
											<Show
												when={display()?.attention && display()}
												fallback={dateHelpers.formatRelativeDate(
													conversation.updatedAt,
												)}
											>
												{(attention) => (
													<Pill size="xs" variant={attention().variant}>
														{attention().label}
													</Pill>
												)}
											</Show>
										}
									/>
								</li>
							);
						}}
					</For>
				</ul>
			</QueryBoundary>
		</HomeCard>
	);
};

export default AgentActivityWidget;
