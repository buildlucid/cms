import { getDeploy } from "../../libs/deploys/registry.js";
import {
	DeployRunsRepository,
	DeployTriggersRepository,
} from "../../libs/repositories/index.js";
import getEarliestTime, {
	type DueTime,
} from "../../utils/helpers/get-earliest-time.js";
import type { ServiceFn } from "../../utils/services/types.js";

/**
 * Returns when the deploy tick next has work, or `null` when it has none: a run timing out, a
 * queued run free to start, a running run to poll, or triggers ready to queue a run. A past time
 * means now.
 */
const getNextWorkAt: ServiceFn<[], Date | null> = async (context) => {
	const DeployRuns = new DeployRunsRepository(context.db);
	const DeployTriggers = new DeployTriggersRepository(context.db);

	const runsRes = await DeployRuns.selectUnfinished();
	if (runsRes.error) return runsRes;

	const triggersRes = await DeployTriggers.selectPending();
	if (triggersRes.error) return triggersRes;

	const now = new Date();
	const times: DueTime[] = [];

	for (const run of runsRes.data) {
		const deploy = getDeploy(context.config, run.deploy_key);
		if (run.status === "queued") {
			//* only configured deploys start queued runs, once nothing else is starting or running
			const blocked = runsRes.data.some(
				(other) =>
					other.deploy_key === run.deploy_key && other.status !== "queued",
			);
			if (deploy && !blocked) times.push({ at: now });
			continue;
		}

		times.push({ at: run.expires_at });
		//* hosts without a webhook are polled on each tick
		if (
			run.status === "running" &&
			run.external_id !== null &&
			deploy &&
			!deploy.provider.webhook
		) {
			times.push({ at: now });
		}
	}

	for (const group of triggersRes.data) {
		const deploy = getDeploy(context.config, group.deploy_key);
		//* triggers for removed deploys are dropped on the next tick
		if (!deploy) {
			times.push({ at: now });
			continue;
		}

		times.push(
			{ at: group.last_at, delayMs: deploy.debounceSeconds * 1000 },
			{ at: group.first_at, delayMs: deploy.maxWaitSeconds * 1000 },
		);
	}

	return { error: undefined, data: getEarliestTime(times) };
};

export default getNextWorkAt;
