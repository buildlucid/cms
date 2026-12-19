import constants from "../../../constants/constants.js";
import {
	advanceToolCursor,
	contextTokens,
	isToolCallComplete,
	settleToolCall,
	tokenLimit,
} from "../../../libs/agent/context.js";
import { textFromParts } from "../../../libs/agent/input.js";
import {
	routineContinuation,
	routineFinishReminder,
} from "../../../libs/agent/instructions/messages.js";
import type { Checkpoint } from "../../../libs/agent/types.js";
import { agentFormatter } from "../../../libs/formatters/index.js";
import { getConversationPermission } from "../../../libs/permission/agent-permissions.js";
import type { AgentRunStatus } from "../../../types/response.js";
import type { ServiceFn } from "../../../utils/services/types.js";
import checkConnectedFeature from "../../ai/checks/check-connected-feature.js";
import checkAgentAccess from "./check-agent-access.js";
import compactContext from "./compact-context.js";
import consumeSteering from "./consume-steering.js";
import executeReadBatch from "./execute-read-batch.js";
import executeToolStep from "./execute-tool-step.js";
import getReadBatch from "./get-read-batch.js";
import getRunMemories from "./get-run-memories.js";
import loadHistory from "./load-history.js";
import resolveModel from "./resolve-model.js";
import resolveRunSetup from "./resolve-run-setup.js";
import runModelTurn from "./run-model-turn.js";
import type { RunSession, SessionRun } from "./run-session.js";
import startNextTurn from "./start-next-turn.js";
import addSubagentWait from "./subagents/add-subagent-wait.js";

/** Runs model turns and tools until execution finishes, pauses or yields to the queue. */
const driveRun: ServiceFn<
	[{ run: SessionRun; checkpoint: Checkpoint; session: RunSession }],
	{ status: AgentRunStatus }
> = async (context, { run, checkpoint, session }) => {
	const { limits } = constants.agent;
	const { mode } = checkpoint;
	const deadline = Date.now() + constants.agent.sliceMs;

	const hasFinished = () => checkpoint.finish !== undefined;
	const isAborted = () => session.signal.aborted;

	const completeRoutineRun = async () => {
		const skipped = checkpoint.calls
			.filter((call) => !isToolCallComplete(checkpoint, call.id))
			.map((call) =>
				settleToolCall(checkpoint, call, {
					status: "skipped",
					output: { error: "Skipped because the routine run has finished." },
				}),
			);
		advanceToolCursor(checkpoint);
		checkpoint.pending = undefined;
		const saved = await session.save();
		if (saved.error) return saved;

		for (const part of skipped) {
			await session.emit({
				messageId: checkpoint.messageId,
				...agentFormatter.formatTool({ part }),
			});
		}
		return session.finish("completed");
	};
	if (hasFinished()) return completeRoutineRun();

	const access = await checkAgentAccess(context, {
		userId: run.user_id,
		agentKey: run.agent_key,
		action: getConversationPermission(run.conversation_kind),
	});
	if (access.error) {
		return session.finish(
			"failed",
			context.translate(access.error.message) ??
				context.translate("server:agent.access.unavailable"),
		);
	}
	const aiAccess = await checkConnectedFeature(context, { feature: "agents" });
	if (aiAccess.error) {
		return session.finish(
			"failed",
			context.translate(aiAccess.error.message) ??
				context.translate("server:agent.access.unavailable"),
		);
	}
	const loadMemories = () =>
		access.data.agent.features.memory.read
			? getRunMemories(context, { userId: run.user_id })
			: Promise.resolve({ error: undefined, data: undefined });
	let memories = await loadMemories();
	if (memories.error) return memories;
	let memoriesFresh = true;

	if (!checkpoint.selection || !checkpoint.model) {
		const model = await resolveModel(context, {
			agentKey: run.agent_key,
			routineId: run.conversation_routine_id,
			selection: checkpoint.selection,
		});
		if (model.error) {
			return session.finish(
				"interrupted",
				context.translate(model.error.message),
			);
		}

		checkpoint.selection = model.data.selection;
		checkpoint.model = {
			id: model.data.model.id,
			tokenLimit: model.data.model.inputTokenLimit,
			toolLimit: model.data.model.toolLimit,
			instructionTokens: model.data.model.instructionTokens,
		};
		checkpoint.measured = undefined;
	}

	const resolve = () =>
		resolveRunSetup(context, {
			...access.data,
			aiAccess: aiAccess.data,
			mode,
			hasHistory: checkpoint.trimmed === true,
			toolLimit: checkpoint.model?.toolLimit,
			screen: checkpoint.screen,
			memories: memories.data,
		});

	if (checkpoint.inFlightWrite) {
		return session.finish(
			"failed",
			context.translate("server:agent.run.write.interrupted"),
		);
	}

	let setup = resolve();

	runLoop: while (true) {
		if (hasFinished()) return completeRoutineRun();
		if (isAborted() || Date.now() > deadline) {
			return session.handOff();
		}

		if (checkpoint.phase === "model") {
			if (!memoriesFresh) {
				memories = await loadMemories();
				if (memories.error) return memories;
			}
			memoriesFresh = false;
			setup = resolve();

			const history = checkpoint.compaction
				? { error: undefined, data: false }
				: await loadHistory(context, { run, checkpoint, setup });
			if (history.error) return history;

			const steered = await consumeSteering(context, { checkpoint, session });
			if (steered.error) return steered;
			if (steered.data) continue;

			const compaction = await compactContext(context, {
				run,
				checkpoint,
				session,
				setup,
				historyFull: history.data,
			});
			if (compaction.kind === "aborted") return session.handOff();
			if (compaction.kind === "continue") continue;
			if (compaction.kind === "stop") {
				return session.finish(compaction.status, compaction.message);
			}
			if (checkpoint.historyAfter !== undefined) continue;

			if (contextTokens(checkpoint, setup) > tokenLimit(checkpoint)) {
				return session.finish(
					"failed",
					context.translate("server:agent.conversation.too.large"),
				);
			}

			if (setup.definitions.length > checkpoint.model.toolLimit) {
				return session.finish(
					"failed",
					context.translate("server:agent.tools.too.many", {
						data: {
							count: setup.definitions.length,
							limit: checkpoint.model.toolLimit,
						},
					}),
				);
			}

			const turn = await runModelTurn(context, {
				run,
				checkpoint,
				session,
				setup,
			});
			if (turn.error) return turn;
			if (turn.data.kind === "aborted") return session.handOff();
			if (turn.data.kind === "overflow") continue;
			if (turn.data.kind === "stop") {
				return session.finish(turn.data.status, turn.data.message);
			}

			if (!checkpoint.calls.length) {
				if (mode === "subagent") {
					const steered = await consumeSteering(context, {
						checkpoint,
						session,
					});
					if (steered.error) return steered;
					if (steered.data) continue;
				}

				const waiting = await addSubagentWait(context, {
					run,
					checkpoint,
					session,
					setup,
				});
				if (waiting.error) return waiting;
				if (waiting.data) continue;

				if (mode !== "routine") return session.finish("completed");
				const reply =
					textFromParts(checkpoint.parts).trim() || checkpoint.reply;
				checkpoint.reply = reply;
				if (checkpoint.nudges >= limits.routineNudges) {
					checkpoint.finish = reply
						? { outcome: "done", summary: reply }
						: {
								outcome: "needs_review",
								summary: context.translate("server:agent.run.summary.missing"),
							};

					return session.finish("completed");
				}

				checkpoint.nudges++;
				checkpoint.messages.push({
					role: "user",
					content: reply ? routineFinishReminder : routineContinuation,
				});
				startNextTurn(checkpoint);
				continue;
			}
		}

		memoriesFresh = false;
		while (checkpoint.cursor < checkpoint.calls.length) {
			if (hasFinished()) return completeRoutineRun();
			if (isAborted() || Date.now() > deadline) {
				return session.handOff();
			}

			const steered = await consumeSteering(context, { checkpoint, session });
			if (steered.error) return steered;
			if (steered.data) continue runLoop;

			const call = checkpoint.calls[checkpoint.cursor];

			if (!call) break;

			const batch = getReadBatch({
				checkpoint,
				setup,
				config: context.config,
			});
			if (batch.length > 1) {
				const step = await executeReadBatch(context, {
					run,
					checkpoint,
					session,
					authority: access.data.authority,
					batch,
				});
				if (step.error) return step;
				if (step.data === "waiting") return session.finish("waiting");
				continue;
			}

			const step = await executeToolStep(context, {
				run,
				mode,
				call,
				checkpoint,
				session,
				setup,
				authority: access.data.authority,
			});
			if (step.error) return step;
			if (step.data === "waiting") return session.finish("waiting");
		}

		if (hasFinished()) return completeRoutineRun();

		startNextTurn(checkpoint);
	}
};

export default driveRun;
