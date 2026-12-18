import constants from "../../constants/constants.js";
import { isAiFeatureEnabled } from "../../libs/config/ai-features.js";
import formatter from "../../libs/formatters/index.js";
import {
	AgentInputsRepository,
	AgentRunsRepository,
} from "../../libs/repositories/index.js";
import getEarliestTime from "../../utils/helpers/get-earliest-time.js";
import type { ServiceFn } from "../../utils/services/types.js";

const MINUTE_MS = 60_000;

/**
 * Returns when an agent tick step next acts, or `null` when none will. Input to recover and
 * interrupted runs count as now. A run waiting on a person counts only once its notification or
 * screen call timeout is due. Content changes count from when they settle while agents are
 * available, and otherwise only from when they expire. A run waiting on sub-agents counts once,
 * shortly after its latest sub-agent finished.
 * @remarks A finishing sub-agent resumes its parent and its write wakes the scheduler, but a tick in
 * a minute that already ran this schedule skips it. The one later check is the fallback for a resume
 * that failed, and counting it only once keeps a wait that stays stuck from ticking every minute.
 */
const getNextTickAt: ServiceFn<[], Date | null> = async (context) => {
	const Inputs = new AgentInputsRepository(context.db);
	const Runs = new AgentRunsRepository(context.db);

	const inputsRes = await Inputs.selectRecoverable();
	if (inputsRes.error) return inputsRes;
	if (inputsRes.data.length > 0) {
		return { error: undefined, data: new Date() };
	}

	const workRes = await Runs.selectNextTickWork();
	if (workRes.error) return workRes;

	const work = workRes.data;
	if (!work) return { error: undefined, data: null };

	const { quietMs, maxWaitMs, expiryMs } = constants.agent.routineEvents;
	const available =
		Number(work.connected) === 1 &&
		isAiFeatureEnabled(context.config, "agents");
	//* The schedule runs on whole minutes, so the check counts until the minute it falls in has come
	let recheckAt: Date | null = null;
	if (work.subagent_finished_at) {
		const finishedAt = Date.parse(
			formatter.formatDate(work.subagent_finished_at),
		);
		const recheckMinute =
			Math.ceil(
				(finishedAt + constants.agent.subagents.waitRecheckMs) / MINUTE_MS,
			) * MINUTE_MS;
		if (recheckMinute > Date.now()) recheckAt = new Date(recheckMinute);
	}

	return {
		error: undefined,
		data: getEarliestTime([
			{ at: work.lease_expires_at },
			{ at: work.interrupted_at },
			{ at: work.queued_at, delayMs: constants.agent.staleQueuedMs },
			{
				at: work.screen_waiting_at,
				delayMs: constants.agent.screenCallTimeoutMs,
			},
			{
				at: work.person_waiting_at,
				delayMs: constants.agent.inputNotifyDelayMs,
			},
			{ at: work.routine_due_at },
			{ at: work.changes_expire_from, delayMs: expiryMs },
			{
				at: work.usage_created_at,
				delayMs: constants.agent.usageReconcileDelayMs,
			},
			{ at: recheckAt },
			...(available
				? [
						{ at: work.changes_last_at, delayMs: quietMs },
						{ at: work.changes_first_at, delayMs: maxWaitMs },
					]
				: []),
		]),
	};
};

export default getNextTickAt;
