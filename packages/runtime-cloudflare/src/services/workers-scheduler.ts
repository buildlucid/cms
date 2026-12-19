import type { RuntimeScheduler } from "@lucidcms/core/types";
// oxlint-disable-next-line lucid/comments -- workerd builds without it don't export waitUntil
// A namespace import, as workerd builds without it don't export `waitUntil`.
import * as workers from "cloudflare:workers";
import getSchedulerObject from "../utils/get-scheduler-object.js";
import getSchedulerService from "../utils/get-scheduler-service.js";

const CLOCK_SKEW_MS = 5_000;

let tickBy = 0;
const waking = new Set<Promise<void>>();

/**
 * Wakes the job scheduler Durable Object after writes, from Worker requests, queue consumers and
 * other Durable Objects alike, or under `--remote` the deployed one through its Worker's scheduler
 * service. Each isolate remembers when the next tick starts and skips the call while that is still
 * ahead, so a busy Worker calls the object about once a minute.
 */
const workersScheduler = {
	wake: (context) => {
		if (tickBy - Date.now() > CLOCK_SKEW_MS) return;

		const scheduler =
			getSchedulerService(context.env) ?? getSchedulerObject(context.env);
		const woken = scheduler.wake().then((at) => {
			tickBy = at;
		});
		const settled = woken
			.catch(() => undefined)
			.finally(() => waking.delete(settled));
		waking.add(settled);
		workers.waitUntil?.(settled);
		return woken;
	},
	/**
	 * Resolves once the wake calls in flight have finished. A command's task server stops as soon as
	 * its task responds, which would otherwise cut off the wake its last write sent.
	 */
	settle: async () => {
		await Promise.all(waking);
	},
} satisfies RuntimeScheduler & { settle: () => Promise<void> };

export default workersScheduler;
