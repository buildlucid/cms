import type { AgentConversation } from "@types";
import { TbOutlineArrowUpRight } from "solid-icons/tb";
import {
	type Component,
	createMemo,
	createSignal,
	For,
	Match,
	Show,
	Switch,
} from "solid-js";
import AgentSidebarCard from "@/components/AgentSidebarCard/AgentSidebarCard";
import DetailsList from "@/components/DetailsList/DetailsList";
import Skeleton from "@/components/Skeleton/Skeleton";
import WebSourceRow from "@/components/WebSourceRow/WebSourceRow";
import api from "@/services/api";
import T from "@/translations";
import { getAgentLabel } from "@/utils/agent-access";
import { resolveModelSelection } from "@/utils/agent-models";
import { aiUsageSessionHref, canViewAiUsage } from "@/utils/ai-usage";
import dateHelpers from "@/utils/date-helpers";
import AgentChatReferences from "./AgentChatReferences";
import AgentChatSubagents from "./AgentChatSubagents";

const shownSources = 3;

const AgentChatDetailsCard: Component<{
	conversation: AgentConversation;
	onClose: () => void;
}> = (props) => {
	// ----------------------------------------
	// State & Hooks
	const [showAll, setShowAll] = createSignal(false);
	const details = api.agent.useGetConversationDetails({
		id: () => props.conversation.id,
	});
	//* shares the composer's query for the chat's models
	const models = api.agent.useGetModels({
		agentKey: () => props.conversation.agentKey,
		routineId: () => props.conversation.routineId ?? undefined,
	});

	// ----------------------------------------
	// Memos
	const data = createMemo(() =>
		details.isSuccess ? details.data.data : undefined,
	);
	const sources = createMemo(() => data()?.sources ?? []);
	const canViewUsage = createMemo(canViewAiUsage);
	const visibleSources = createMemo(() =>
		showAll() ? sources() : sources().slice(0, shownSources),
	);
	//* a sub-agent keeps the model the agent that started it chose, so it is shown here rather than picked
	const subagentModel = createMemo(() => {
		if (!props.conversation.parentConversationId || !models.isSuccess) {
			return undefined;
		}
		const catalog = models.data.data;
		const { model, effort } = resolveModelSelection(
			catalog,
			props.conversation.modelSelection ?? catalog.default,
		);
		return model ? { name: model.name, effort } : undefined;
	});

	// ----------------------------------------
	// Render
	return (
		<AgentSidebarCard
			label={T()("agent.chat.details.title")}
			title={props.conversation.title}
			onClose={props.onClose}
		>
			<DetailsList
				layout="columns"
				padding="sm"
				items={[
					{
						label: T()("agent.chat.details.agent"),
						value: getAgentLabel(props.conversation.agentKey),
					},
					{
						label: T()("agent.models.label"),
						value: subagentModel()?.name,
						show: !!subagentModel(),
					},
					{
						label: T()("agent.models.effort"),
						value: (
							<Show when={subagentModel()?.effort}>
								{(effort) => T()(`agent.models.effort.${effort()}`)}
							</Show>
						),
						show: !!subagentModel()?.effort,
					},
					{
						label: T()("agent.chat.details.confirmation"),
						value: T()(
							`agent.confirmation.mode.${props.conversation.confirmationMode}`,
						),
					},
					{
						label: T()("agent.chat.details.started"),
						value: props.conversation.createdAt && (
							<Timestamp value={props.conversation.createdAt} />
						),
					},
					{
						label: T()("agent.chat.details.updated"),
						value: props.conversation.updatedAt && (
							<Timestamp value={props.conversation.updatedAt} />
						),
					},
					{
						label: T()("agent.chat.details.usage"),
						show: canViewUsage(),
						value: (
							<a
								href={aiUsageSessionHref({
									type: "agent",
									id: props.conversation.id,
								})}
								class="inline-flex min-h-6 items-center gap-1 rounded-sm text-body underline-offset-2 transition-colors hover:text-title hover:underline focus-ring"
							>
								{T()("agent.chat.details.usage.view")}
								<TbOutlineArrowUpRight
									size={14}
									class="shrink-0 text-icon"
									aria-hidden="true"
								/>
							</a>
						),
					},
				]}
			/>
			{/* a sub-agent opens from the chat that started it, so it lists none of its own */}
			<Show when={!props.conversation.parentConversationId}>
				<AgentChatSubagents conversationId={props.conversation.id} />
			</Show>
			<AgentChatReferences
				conversationId={props.conversation.id}
				agentKey={props.conversation.agentKey}
			/>
			<section
				aria-labelledby="agent-chat-sources-title"
				class="flex flex-col gap-2 border-t border-border pt-4"
			>
				<h3
					id="agent-chat-sources-title"
					class="flex items-baseline justify-between text-xs text-muted"
				>
					{T()("agent.chat.details.sources")}
					<Show when={sources().length > 0}>
						<span class="tabular-nums">{sources().length}</span>
					</Show>
				</h3>
				<Switch>
					<Match when={details.isError}>
						<p class="text-xs text-muted">
							{T()("agent.chat.details.unavailable")}
						</p>
					</Match>
					<Match when={!data()}>
						<Skeleton>
							<span class="skeleton block h-8 w-full" />
						</Skeleton>
					</Match>
					<Match when={sources().length === 0}>
						<p class="text-xs text-muted">
							{T()("agent.chat.details.sources.none")}
						</p>
					</Match>
					<Match when={true}>
						<ul class="flex flex-col gap-0.5">
							<For each={visibleSources()}>
								{(source) => (
									<li>
										<WebSourceRow url={source.url} title={source.title} />
									</li>
								)}
							</For>
						</ul>
						<Show when={sources().length > shownSources}>
							<button
								type="button"
								class="self-start rounded-sm min-h-7 text-xs font-medium text-body transition-colors hover:text-title focus-ring"
								aria-expanded={showAll() ? "true" : "false"}
								onClick={() => setShowAll((value) => !value)}
							>
								{showAll()
									? T()("common.show_less")
									: T()("agent.tool.group.show", {
											count: sources().length - shownSources,
										})}
							</button>
						</Show>
					</Match>
				</Switch>
			</section>
		</AgentSidebarCard>
	);
};

const Timestamp: Component<{ value: string }> = (props) => {
	// ----------------------------------------
	// Render
	return (
		<time
			datetime={props.value}
			title={dateHelpers.formatFullDate(props.value, { includeTime: true })}
		>
			{dateHelpers.formatTimestamp(props.value)}
		</time>
	);
};

export default AgentChatDetailsCard;
