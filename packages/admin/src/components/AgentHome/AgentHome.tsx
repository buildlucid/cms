import { useLocation, useNavigate } from "@solidjs/router";
import { Dynamic } from "@solidjs/web";
import type { Agent, AgentConfirmationMode } from "@types";
import classnames from "classnames";
import {
	type Accessor,
	type Component,
	createEffect,
	createMemo,
	createSignal,
	For,
	Show,
} from "solid-js";
import AgentComposer, {
	type AgentComposerHandle,
} from "@/components/AgentComposer/AgentComposer";
import AgentConfirmationPicker from "@/components/AgentConfirmationPicker/AgentConfirmationPicker";
import AgentModelPicker from "@/components/AgentModelPicker/AgentModelPicker";
import AgentUnavailableNotice from "@/components/AgentUnavailableNotice/AgentUnavailableNotice";
import QueryBoundary from "@/components/QueryBoundary/QueryBoundary";
import { useAgentSession } from "@/hooks/useAgentSession/useAgentSession";
import useFirstPaint from "@/hooks/useFirstPaint/useFirstPaint";
import useGetAgentDefinitions from "@/services/api/agent/useGetDefinitions";
import useGetAgentModels from "@/services/api/agent/useGetModels";
import userPreferencesStore from "@/store/userPreferencesStore/userPreferencesStore";
import T, { translateAdminCopy } from "@/translations";
import {
	getAgentAccess,
	getAgentUnavailableReason,
} from "@/utils/agent-access";
import { getAvailableModelSelection } from "@/utils/agent-models";
import type { AgentReferenceItem } from "@/utils/agent-references";
import { getGreeting, greetingName } from "@/utils/greeting";
import { getNewChatHref } from "@/utils/home-view";
import { startViewTransition } from "@/utils/view-transition";
import AgentPicker from "./parts/AgentPicker";
import AgentSuggestionButton from "./parts/AgentSuggestionButton";
import AgentWaitingChats from "./parts/AgentWaitingChats";

const headingClasses =
	"text-[1.375rem] leading-7 @lg/ask:text-[1.75rem] @lg/ask:leading-9 short:text-xl short:leading-6";
const pageClasses =
	"mx-auto flex w-full max-w-3xl flex-col gap-5 pt-8 pb-4 @lg/ask:gap-7 @lg/ask:pt-[clamp(2rem,calc(25dvh-7rem),8rem)] @lg/ask:pb-10 short:gap-3 short:pt-2";

//* Keep one welcome across the page and panel until a chat is created.
const welcomes = [
	{ greeting: undefined, prompt: "agent.home.title" },
	{ greeting: "agent.home.greeting.hello", prompt: "agent.home.prompt.help" },
	{
		greeting: "agent.home.greeting.good.to.see",
		prompt: "agent.home.prompt.start",
	},
	{ greeting: "agent.home.greeting.hi", prompt: "agent.home.prompt.next" },
] as const;
let welcomeIndex = Math.floor(Math.random() * welcomes.length);

const AgentHome: Component<{
	/** @default "page" */
	variant?: "page" | "panel";
}> = (props) => {
	// ----------------------------------------
	// State & Hooks
	const location = useLocation();
	const navigate = useNavigate();
	const session = useAgentSession();
	const [confirmationMode, setConfirmationMode] =
		createSignal<AgentConfirmationMode>("tool-defaults");
	const [composerBlank, setComposerBlank] = createSignal(true);
	const [composer, setComposer] = createSignal<AgentComposerHandle>();
	const painted = useFirstPaint();
	const definitions = useGetAgentDefinitions();

	// ----------------------------------------
	// Memos
	const panel = createMemo(() => props.variant === "panel");
	const accessibleAgents = createMemo(() => {
		const access = getAgentAccess();
		return panel() ? access.sidebar : access.chat;
	});
	const agents = createMemo(() => {
		const usable = new Set(accessibleAgents().map((agent) => agent.key));
		return (
			definitions.data?.data.agents.filter((agent) => usable.has(agent.key)) ??
			[]
		);
	});
	const unavailable = createMemo(
		() => getAgentUnavailableReason() !== undefined,
	);
	const agent = createMemo(
		() =>
			agents().find(
				(agent) => agent.key === userPreferencesStore.getAgentKey(),
			) ?? agents()[0],
	);
	const hasSuggestions = createMemo(
		() => (agent()?.suggestions.length ?? 0) > 0,
	);
	const showSuggestions = createMemo(() => hasSuggestions() && composerBlank());
	//* the last agent's suggestions stay while their space closes, rather than vanishing first
	const shownSuggestions = createMemo<Agent["suggestions"]>((previous = []) =>
		hasSuggestions() ? (agent()?.suggestions ?? []) : previous,
	);
	const models = useGetAgentModels({ agentKey: () => agent()?.key });
	const modelSelection = createMemo(() => {
		const key = agent()?.key;
		if (!key || !models.isSuccess) return null;
		return getAvailableModelSelection(
			models.data.data,
			userPreferencesStore.getAgentModelSelection(key),
		);
	});
	const welcome = welcomes[welcomeIndex] ?? welcomes[0];
	const greeting = createMemo(() =>
		welcome.greeting
			? T()(welcome.greeting, { name: greetingName() })
			: getGreeting(),
	);
	const showPicker = createMemo(() =>
		definitions.isLoading ? accessibleAgents().length > 1 : agents().length > 1,
	);

	// ----------------------------------------
	// Functions
	const start = (
		text: string,
		_mode: "send" | "steer" = "send",
		references: AgentReferenceItem[] = [],
	) => {
		const selected = agent();
		if (
			!selected ||
			!definitions.data?.data.enabled ||
			unavailable() ||
			!models.isSuccess
		) {
			return false;
		}

		const input = {
			text,
			references,
			agentKey: selected.key,
			confirmationMode: confirmationMode(),
			modelSelection: modelSelection() ?? undefined,
		};
		const inPanel = panel();
		//* Start the request with the navigation. Otherwise a fast failure can
		//* restore the draft before the transition opens the unsaved chat.
		const openChat = () => {
			const { id, created } = session.start(input);
			const href = `/admin/agent/chats/${id}`;
			if (!inPanel) navigate(href, { state: { unsaved: true } });
			void created.then((saved) => {
				if (saved) {
					welcomeIndex = (welcomeIndex + 1) % welcomes.length;
				} else if (!inPanel && location.pathname === href) {
					navigate(getNewChatHref(), { replace: true });
				}
			});
		};

		if (inPanel) {
			openChat();
		} else {
			startViewTransition(openChat, {
				ready: "[data-agent-chat] .agent-composer-morph",
			});
		}
		return true;
	};

	const renderGreeting = () => (
		<div class="flex min-w-0 flex-col items-center gap-1 text-center">
			<Dynamic
				component={panel() ? "h2" : "h1"}
				class={classnames(
					"max-w-full text-balance wrap-anywhere font-semibold tracking-tight text-title",
					panel() ? "text-lg" : headingClasses,
				)}
			>
				{greeting()}
			</Dynamic>
			<Show
				when={showPicker()}
				fallback={
					<p
						class={classnames("text-sm text-balance text-muted", {
							"@lg/ask:text-base short:text-sm": !panel(),
						})}
					>
						{T()(welcome.prompt)}
					</p>
				}
			>
				<Show
					when={agent()}
					fallback={
						<span class="skeleton my-2 h-4 w-24 rounded-md pointer-coarse:my-2.5" />
					}
				>
					{(current) => (
						<AgentPicker
							agents={agents()}
							selected={current()}
							onSelect={(agent) => userPreferencesStore.setAgentKey(agent.key)}
						/>
					)}
				</Show>
			</Show>
		</div>
	);
	//* takes an accessor, so switching agents updates the box rather than rebuilding it
	const renderComposer = (current: Accessor<Agent>) => (
		<AgentComposer
			variant={panel() ? "panel" : showSuggestions() ? "new" : "expanded"}
			ref={setComposer}
			class="agent-composer-morph"
			autofocus={true}
			onBlankChange={setComposerBlank}
			disabled={!models.isSuccess}
			placeholder={T()(
				models.isError
					? "agent.composer.placeholder.unreachable"
					: "agent.composer.placeholder",
			)}
			draftKey="new"
			screen={session.screen.current()}
			agentKey={current().key}
			features={current().features}
			capabilities={current().capabilities}
			capabilityHints={!panel()}
			onSubmit={start}
			controls={
				<AgentConfirmationPicker
					value={confirmationMode()}
					onChange={setConfirmationMode}
				/>
			}
			end={
				<AgentModelPicker
					agentKey={current().key}
					value={modelSelection()}
					onChange={(selection) =>
						userPreferencesStore.setAgentModelSelection(
							current().key,
							selection,
						)
					}
				/>
			}
		/>
	);
	const renderSuggestions = () => (
		<div class="flex flex-col gap-2.5">
			<Show when={!panel()}>
				<h2 class="text-ui font-medium text-body">
					{T()("agent.home.suggestions")}
				</h2>
			</Show>
			<ul
				class={
					panel()
						? "flex flex-col divide-y divide-border overflow-hidden rounded-xl border border-border bg-card/50"
						: "grid gap-2 @lg/ask:grid-cols-2 @lg/ask:gap-3"
				}
			>
				<For each={shownSuggestions()}>
					{(suggestion) => (
						<AgentSuggestionButton
							suggestion={suggestion}
							disabled={!models.isSuccess}
							compact={panel()}
							onSelect={() => {
								void start(translateAdminCopy(suggestion.message));
							}}
						/>
					)}
				</For>
			</ul>
		</div>
	);

	// ----------------------------------------
	// Effects
	//* Preload the conversation as the user composes the first message.
	createEffect(
		() => !panel() && !composerBlank(),
		(composing) => {
			if (composing) {
				void import("@/containers/AgentConversationPage/AgentConversationPage");
			}
		},
	);
	createEffect(
		() => [session.attached(), composer()] as const,
		([references, handle]) => {
			if (!handle || !references) return;
			session.takeAttached();
			handle.attach(references);
		},
	);

	// ----------------------------------------
	// Render
	return (
		<QueryBoundary
			class={classnames("w-full grow", panel() ? "min-h-0" : "@container/ask")}
			loading={definitions.isLoading}
			loadingFallback={
				<Show
					when={panel()}
					fallback={
						<section class={pageClasses}>
							{renderGreeting()}
							<span class="skeleton block h-29 w-full rounded-2xl short:h-21" />
						</section>
					}
				>
					<section class="flex w-full grow flex-col">
						<div class="my-auto px-5 py-6 short:py-3">{renderGreeting()}</div>
						<div class="px-3 pb-3">
							<span class="skeleton block h-36 w-full rounded-2xl" />
						</div>
					</section>
				</Show>
			}
			error={definitions.isLoadingError}
			onRetry={() => definitions.refetch()}
			empty={!definitions.data?.data.enabled || agents().length === 0}
		>
			<Show when={agent()}>
				{(current) => (
					<Show
						when={panel()}
						fallback={
							<section class={pageClasses}>
								{renderGreeting()}
								<AgentUnavailableNotice>
									<div class="flex flex-col">
										{renderComposer(current)}
										<div
											class={classnames("grid", {
												"transition-[grid-template-rows,opacity] duration-160 ease-out motion-reduce:transition-none":
													painted(),
												"grid-rows-[1fr]": showSuggestions(),
												"grid-rows-[0fr] opacity-0": !showSuggestions(),
											})}
											inert={!showSuggestions()}
										>
											<div class="min-h-0 overflow-hidden">
												<div class="pt-5 @lg/ask:pt-7 short:pt-4">
													{renderSuggestions()}
												</div>
											</div>
										</div>
										<AgentWaitingChats
											agentKey={showPicker() ? current().key : undefined}
											class="pt-6"
										/>
									</div>
								</AgentUnavailableNotice>
							</section>
						}
					>
						<section class="flex min-h-0 w-full grow flex-col overflow-y-auto scrollbar">
							<div class="flex min-h-20 grow flex-col overflow-y-auto scrollbar px-5 py-6 short:py-3">
								<div class="my-auto flex flex-col gap-6">
									{renderGreeting()}
									<Show when={hasSuggestions() && !unavailable()}>
										{renderSuggestions()}
									</Show>
								</div>
							</div>
							<div class="shrink-0 px-3 pb-3">
								<AgentUnavailableNotice>
									{renderComposer(current)}
								</AgentUnavailableNotice>
							</div>
						</section>
					</Show>
				)}
			</Show>
		</QueryBoundary>
	);
};

export default AgentHome;
