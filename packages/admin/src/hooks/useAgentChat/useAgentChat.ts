import type {
	AgentDelivery,
	AgentInput,
	AgentInputAction,
} from "@lucidcms/types";
import { useQueryClient } from "@tanstack/solid-query";
import type {
	AgentContextUsage,
	AgentConversation,
	AgentInteractionAction,
	AgentMessage,
	AgentReferenceInput,
	AgentResource,
	AgentScreen,
	ResponseBody,
} from "@types";
import {
	type Accessor,
	createEffect,
	createMemo,
	createSignal,
	createStore,
	onCleanup,
	reconcile,
	untrack,
} from "solid-js";
import { submitInput, updateInput } from "@/services/api/agent/input";
import streamRun, { runStreamUrls } from "@/services/api/agent/stream-run";
import useCancelRun from "@/services/api/agent/useCancelRun";
import useGetConversation from "@/services/api/agent/useGetConversation";
import useGetMessages from "@/services/api/agent/useGetMessages";
import useGetSubagents from "@/services/api/agent/useGetSubagents";
import { queryKeys } from "@/services/query-keys";
import T from "@/translations";
import { refreshAgentChanges } from "@/utils/agent-changes";
import {
	awaitsDelivery,
	completedTools,
	createAgentMessages,
	findPendingInteraction,
	isRunFinished,
	isRunWorking,
	isWaitingOnSubagents,
	settlesInteraction,
} from "@/utils/agent-chat";
import {
	type AgentReferenceItem,
	agentReferenceInput,
} from "@/utils/agent-references";
import {
	isScreenCallData,
	memoryTools,
	referencesWidget,
	deployTools,
	referenceTools,
	screenWidget,
	subagentTools,
	webReadTool,
	webSearchTool,
} from "@/utils/agent-tools";
import cloneStoreValue from "@/utils/clone-store-value";
import { getDefaultTimezone } from "@/utils/request-schedule";

type PendingSubmission = {
	text: string;
	references: AgentReferenceInput[];
	screen?: AgentScreen;
	timezone: string;
	delivery: AgentDelivery;
	inputId: string;
};

/**
 * Loads a conversation and streams the agent's replies over its saved history.
 * Messages sent while the agent is busy are queued.
 */
export const useAgentChat = (
	conversationId: Accessor<string | undefined>,
	options: {
		/** Called with what each completed tool call changed, after its views refresh. */
		onChanges?: (changes: AgentResource[]) => void;
		/** The admin screen messages are sent from, which answers the agent's builder tools. */
		screen?: Accessor<AgentScreen | undefined>;
	} = {},
) => {
	// ----------------------------------------
	// State & Hooks
	const queryClient = useQueryClient();
	const [streaming, setStreaming] = createSignal(false);
	const [responding, setResponding] = createSignal(false);
	const [liveRunId, setLiveRunId] = createSignal<string>();
	const [error, setError] = createSignal<string>();
	const [liveContext, setLiveContext] = createSignal<AgentContextUsage>();
	const [inputs, setInputs] = createStore<AgentInput[]>([]);
	const transcript = createAgentMessages();
	const messages = transcript.messages;
	let retrySubmission: PendingSubmission | undefined;
	let controller: AbortController | undefined;
	let streamingConversationId: string | undefined;

	// ----------------------------------------
	// Queries & Mutations
	const conversation = useGetConversation({
		id: conversationId,
		poll: (data) => {
			if (!untrack(streaming) && awaitsDelivery(data)) return 1_000;
			if (isWaitingOnSubagents(data.latestRun)) return 3_000;
			return data.titleStatus === "generating" ? 4_000 : false;
		},
	});
	const subagents = useGetSubagents({ id: conversationId });
	const data = createMemo(() =>
		conversation.isSuccess ? conversation.data.data : undefined,
	);
	const latestRun = createMemo(() => data()?.latestRun);
	const background = createMemo(
		() => !streaming() && isRunWorking(latestRun()?.status),
	);
	const messageHistory = useGetMessages({ id: conversationId });
	const history = messageHistory.query;
	const cancelRun = useCancelRun();

	// ----------------------------------------
	// Memos
	const waitingOnSubagents = createMemo(() =>
		isWaitingOnSubagents(latestRun()),
	);
	const busySubagents = createMemo(
		() =>
			subagents.data?.data.subagents.filter(
				(subagent) =>
					subagent.latestRun && !isRunFinished(subagent.latestRun.status),
			).length ?? 0,
	);
	const saved = createMemo(() =>
		(history.isSuccess ? history.data.pages : [])
			.toReversed()
			.flatMap((page) => page.data),
	);
	const waitingOn = createMemo(() =>
		latestRun()?.status === "waiting" && (!streaming() || responding())
			? findPendingInteraction(messages, latestRun()?.id)
			: undefined,
	);
	const screenCall = createMemo(() => {
		const pending = waitingOn();
		return pending?.widget.key === screenWidget &&
			isScreenCallData(pending.widget.data)
			? { ...pending, call: pending.widget.data }
			: undefined;
	});
	const pendingInteraction = createMemo(() =>
		screenCall() || waitingOnSubagents() ? undefined : waitingOn(),
	);
	const activeRunId = createMemo(
		() =>
			liveRunId() ??
			(isRunWorking(latestRun()?.status) || latestRun()?.status === "waiting"
				? latestRun()?.id
				: undefined),
	);

	// ----------------------------------------
	// Functions
	const refreshConversation = (id: string) =>
		queryClient.invalidateQueries({
			queryKey: queryKeys.agent.conversation(id),
			exact: true,
		});
	const refreshReferences = (id: string) =>
		queryClient.invalidateQueries({
			queryKey: queryKeys.agent.references(id),
		});
	const refreshDetails = (id: string) =>
		queryClient.invalidateQueries({
			queryKey: queryKeys.agent.conversationDetails(id),
			exact: true,
		});
	const refreshSubagents = (id: string) =>
		queryClient.invalidateQueries({
			queryKey: queryKeys.agent.subagents(id),
			exact: true,
		});
	const refreshAfterTool = (
		id: string,
		tool: ReturnType<typeof completedTools>[number],
	) => {
		if (tool.changes.length > 0 || referenceTools.has(tool.toolKey)) {
			void refreshReferences(id);
		}
		if (tool.toolKey === webSearchTool || tool.toolKey === webReadTool) {
			void refreshDetails(id);
		}
		if (memoryTools.has(tool.toolKey)) {
			void queryClient.invalidateQueries({
				queryKey: queryKeys.agent.memories(),
			});
		}
		if (deployTools.has(tool.toolKey)) {
			void queryClient.invalidateQueries({ queryKey: queryKeys.deploys.all() });
		}
		if (subagentTools.has(tool.toolKey)) void refreshSubagents(id);
		refreshAgentChanges(queryClient, tool.changes);
		if (tool.changes.length > 0) options.onChanges?.(tool.changes);
	};
	const patchConversation = (
		id: string,
		patch: (conversation: AgentConversation) => AgentConversation,
	) =>
		queryClient.setQueryData<ResponseBody<AgentConversation>>(
			queryKeys.agent.conversation(id),
			(response) =>
				response ? { ...response, data: patch(response.data) } : response,
		);
	const refreshAccess = () =>
		queryClient.invalidateQueries({ queryKey: queryKeys.connection.status() });
	const failed = (cause: unknown) => {
		void refreshAccess();
		setError(
			cause instanceof Error ? cause.message : T()("agent.errors.stream"),
		);
		return false;
	};

	const stream = (
		url: (conversationId: string) => string,
		options: {
			body?: Record<string, unknown>;
			prepare?: (messages: AgentMessage[]) => AgentMessage[];
			interactionId?: string;
		} = {},
	) => {
		const id = conversationId();
		if (!id || streaming()) return Promise.resolve(false);

		const accepted = Promise.withResolvers<boolean>();
		const current = new AbortController();
		const refreshedTools = new Set<string>();
		const referencedMessages = new Set<string>();
		let started = false;
		let connected = false;

		controller = current;
		streamingConversationId = id;
		setError(undefined);
		setStreaming(true);
		transcript.replace(options.prepare?.(saved()) ?? saved());

		void (async () => {
			try {
				await streamRun({
					url: url(id),
					body: options.body,
					signal: current.signal,
					onAccepted: () => {
						connected = true;
						if (!options.interactionId) accepted.resolve(true);
					},
					onEvent: (event) => {
						if (conversationId() !== id || current.signal.aborted) return;
						if (
							options.interactionId &&
							settlesInteraction(event, options.interactionId)
						) {
							accepted.resolve(true);
						}

						switch (event.type) {
							case "error":
								void refreshAccess();
								setError(event.message);
								return;
							case "context":
								if (
									untrack(liveContext)?.status === "compacting" &&
									event.context.status === "ready"
								) {
									void refreshConversation(id);
								}
								setLiveRunId(event.runId);
								setLiveContext(event.context);
								return;
							case "inputs":
								patchConversation(id, (data) => ({
									...data,
									inputs: event.inputs,
									queuePaused: event.queuePaused,
								}));
								return;
							case "next":
								patchConversation(id, (data) => ({
									...data,
									latestRun: {
										id: event.runId,
										status: "queued",
										outcome: null,
										errorMessage: null,
										waitingFor: null,
									},
								}));
								return;
							case "start":
								if (started) break;
								started = true;
								setLiveRunId(event.runId);
								void refreshConversation(id);
								void refreshReferences(id);
								break;
							default:
								break;
						}

						if (event.type === "widget" && event.key === referencesWidget) {
							void refreshReferences(id);
						}
						if (event.type === "message") {
							const linked = event.message.parts.filter(
								(part) =>
									part.type === "reference" ||
									(part.type === "widget" && part.key === referencesWidget),
							).length;
							const key = `${event.message.id}:${linked}`;
							if (linked > 0 && !referencedMessages.has(key)) {
								referencedMessages.add(key);
								void refreshReferences(id);
							}
						}
						for (const tool of completedTools(event)) {
							if (refreshedTools.has(tool.key)) continue;
							refreshedTools.add(tool.key);
							refreshAfterTool(id, tool);
						}

						transcript.apply(event, id);
					},
				});
			} catch (cause) {
				if (!current.signal.aborted) failed(cause);
			} finally {
				await Promise.allSettled([
					conversationId() === id
						? messageHistory.refreshLatest(
								// oxlint-disable-next-line typescript/no-unnecessary-condition -- set in onAccepted while the stream runs
								connected ? cloneStoreValue(messages) : undefined,
							)
						: Promise.resolve(),
					refreshConversation(id),
					refreshReferences(id),
					refreshDetails(id),
					queryClient.invalidateQueries({
						queryKey: queryKeys.agent.conversationLists(),
					}),
				]);

				if (controller === current) {
					controller = undefined;
					setStreaming(false);
					transcript.replace(saved());
					setLiveRunId(undefined);
					setLiveContext(undefined);
				}
				accepted.resolve(false);
			}
		})();

		return accepted.promise;
	};

	const submit = async (id: string, pending: PendingSubmission) => {
		setError(undefined);
		patchConversation(id, (data) => ({
			...data,
			inputs: [
				...(data.inputs ?? []).filter((input) => input.id !== pending.inputId),
				{
					id: pending.inputId,
					text: pending.text,
					references: pending.references,
					screen: pending.screen ?? null,
					status: "pending",
					delivery: pending.delivery,
				},
			],
		}));
		try {
			await submitInput({ conversationId: id, ...pending });
			void queryClient.invalidateQueries({
				queryKey: queryKeys.notifications.summary(),
			});
			await refreshConversation(id);
			return true;
		} catch (cause) {
			patchConversation(id, (data) => ({
				...data,
				inputs: data.inputs?.filter((input) => input.id !== pending.inputId),
			}));
			return failed(cause);
		}
	};

	// ----------------------------------------
	// Effects
	createEffect(
		(): AgentInput[] => data()?.inputs ?? [],
		(next) => {
			setInputs(reconcile(next, "id"));
		},
	);
	createEffect(saved, (rows) => {
		untrack(() => {
			if (!streaming() || streamingConversationId !== conversationId()) {
				transcript.replace(rows);
				return;
			}
			const current = [...messages];
			const first = current[0]?.position;
			transcript.replace([
				...rows.filter((row) => first === undefined || row.position < first),
				...current,
			]);
		});
	});
	createEffect(
		conversationId,
		() => {
			controller?.abort();
			controller = undefined;
			streamingConversationId = undefined;
			setStreaming(false);
			setLiveRunId(undefined);
			setLiveContext(undefined);
			untrack(() => transcript.replace(saved()));
			retrySubmission = undefined;
			setError(undefined);
		},
		{ defer: true },
	);
	createEffect(
		() => background() && history.isSuccess,
		(watch) => {
			const run = untrack(latestRun);
			if (!watch || !run || untrack(error)) return;
			void untrack(() => stream(() => runStreamUrls.watch(run.id)));
		},
	);
	createEffect(
		() => [latestRun()?.id, latestRun()?.status],
		() => {
			if (!untrack(streaming)) {
				void untrack(() => messageHistory.refreshLatest()).catch(failed);
			}
			const id = untrack(conversationId);
			if (id) void refreshSubagents(id);
		},
		{ defer: true },
	);
	createEffect(
		busySubagents,
		(busy, previous) => {
			const id = untrack(conversationId);
			if (id && previous !== undefined && busy < previous) {
				void refreshConversation(id);
			}
		},
		{ defer: true },
	);
	onCleanup(() => controller?.abort());

	// ----------------------------------------
	// Return
	return {
		conversation,
		data,
		context: createMemo(() => liveContext() ?? data()?.context),
		compactions: createMemo(() => data()?.compactions ?? []),
		compact: () =>
			stream(runStreamUrls.compact, {
				body: { runId: crypto.randomUUID() },
			}),
		/** Answers again after the latest run failed, without sending a new message. */
		retry: () =>
			stream(runStreamUrls.retry, {
				body: { runId: crypto.randomUUID() },
			}),
		history,
		messages,
		pendingInteraction,
		activeRunId,
		error,
		streaming,
		/** The screen call the run waits on, for this tab's screen to answer. */
		screenCall,
		working: createMemo(
			() =>
				streaming() ||
				background() ||
				screenCall() !== undefined ||
				waitingOnSubagents(),
		),
		waiting: createMemo(
			() =>
				latestRun()?.status === "waiting" &&
				screenCall() === undefined &&
				!waitingOnSubagents(),
		),
		/** The chat's parent and sub-agents, kept fresh while any is still going. */
		subagents: createMemo(() => subagents.data?.data),
		/** The run is paused until its sub-agents finish, which a message steers it out of. */
		waitingOnSubagents,
		/** The chat that started this one, when it is a sub-agent's. */
		parentId: createMemo(() => data()?.parentConversationId ?? undefined),
		inputs,
		queuePaused: createMemo(() => data()?.queuePaused ?? false),
		/** Sends a message. While the agent is busy it queues, or steers the current run. */
		send: async (
			text: string,
			mode: "send" | "steer" = "send",
			attachments: AgentReferenceItem[] = [],
		) => {
			const references = attachments.map(agentReferenceInput);
			const screen = options.screen?.();
			const id = conversationId();
			if (!id) return false;
			const targetRunId = activeRunId();
			const delivery: AgentDelivery =
				mode === "steer" && targetRunId
					? { kind: "steer", targetRunId }
					: { kind: "queue" };
			const pending =
				retrySubmission?.text === text &&
				JSON.stringify(retrySubmission.references) ===
					JSON.stringify(references) &&
				JSON.stringify(retrySubmission.screen) === JSON.stringify(screen) &&
				JSON.stringify(retrySubmission.delivery) === JSON.stringify(delivery)
					? retrySubmission
					: {
							text,
							references,
							screen,
							timezone: getDefaultTimezone(),
							delivery,
							inputId: crypto.randomUUID(),
						};
			retrySubmission = pending;

			const queued =
				streaming() ||
				background() ||
				waitingOn() !== undefined ||
				data()?.queuePaused ||
				(data()?.inputs?.length ?? 0) > 0;
			const accepted = queued
				? await submit(id, pending)
				: await stream(runStreamUrls.send, {
						body: pending,
						prepare: (messages) => [
							...messages,
							{
								id: pending.inputId,
								conversationId: id,
								runId: pending.inputId,
								role: "user",
								position: (messages.at(-1)?.position ?? 0) + 1,
								parts: [
									...(text ? [{ type: "text" as const, text }] : []),
									...attachments.map((reference) => ({
										type: "reference" as const,
										reference,
									})),
									...(screen ? [{ type: "screen" as const, screen }] : []),
								],
								createdAt: new Date().toISOString(),
							},
						],
					});
			if (accepted && retrySubmission === pending) retrySubmission = undefined;
			return accepted;
		},
		respond: async (
			interaction: { runId: string; id: string },
			response: Record<string, unknown>,
			action: AgentInteractionAction = "submit",
		) => {
			if (streaming()) return { error: T()("agent.interaction.submitting") };
			setResponding(true);
			try {
				const accepted = await stream(
					() => runStreamUrls.respond(interaction.runId),
					{
						body: { interactionId: interaction.id, response, action },
						interactionId: interaction.id,
					},
				);
				if (accepted) {
					void queryClient.invalidateQueries({
						queryKey: queryKeys.notifications.summary(),
					});
				}
				return accepted
					? { error: undefined }
					: { error: error() ?? T()("agent.errors.stream") };
			} finally {
				setResponding(false);
			}
		},
		/** Changes pending input. The row changes straight away and is corrected if the server refuses. */
		updateInput: async (action: AgentInputAction) => {
			const id = conversationId();
			if (!id) return false;
			setError(undefined);
			patchConversation(id, (data) => ({
				...data,
				queuePaused:
					action.kind === "resume" || action.kind === "clear"
						? false
						: data.queuePaused,
				inputs: data.inputs?.flatMap((input) => {
					if (action.kind === "clear") return [];
					if (!("id" in action) || input.id !== action.id) return [input];
					if (action.kind === "cancel") return [];
					return [
						{
							...input,
							delivery: { kind: "steer", targetRunId: action.targetRunId },
						},
					];
				}),
			}));
			try {
				await updateInput({ conversationId: id, action });
				await refreshConversation(id);
				return true;
			} catch (cause) {
				await refreshConversation(id);
				return failed(cause);
			}
		},
		/** Cancels the run rather than leaving it to finish in the background. */
		stop: async () => {
			const id = liveRunId() ?? latestRun()?.id;
			const chatId = conversationId();
			if (id && chatId) {
				await cancelRun.action
					.mutate({ id, conversationId: chatId })
					.catch(() => undefined);
			}
			controller?.abort();
		},
	};
};

export type AgentChat = ReturnType<typeof useAgentChat>;

export default useAgentChat;
