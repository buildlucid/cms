import { setupJobScheduler } from "@lucidcms/core/runtime";
import type {
	EnvironmentVariables,
	LucidInvocation,
} from "@lucidcms/core/types";
import constants from "../constants.js";
import type { CloudflareExecutionContext } from "../types.js";

/** The host's own cron handler, which keeps the original controller and Worker receiver. */
export type WorkerScheduled = (
	controller: { scheduledTime: number; cron: string },
	env: EnvironmentVariables,
	ctx: CloudflareExecutionContext,
) => unknown;

/** Who receives the every-minute tick. Other schedules always belong to the host. */
export type ScheduleOwner = "host" | "lucid" | "shared";

/** Runs Lucid's job scheduler on its own tick and forwards hosted cron events to their handler. */
const createScheduledHandler =
	(
		createInvocation: (
			env: EnvironmentVariables,
			ctx: CloudflareExecutionContext,
		) => Promise<LucidInvocation>,
		host?: {
			worker: { scheduled?: WorkerScheduled };
			schedule: ScheduleOwner;
		},
	): WorkerScheduled =>
	async (controller, env, ctx) => {
		if (
			host &&
			(host.schedule === "host" ||
				controller.cron !== constants.JOB_SCHEDULER_CRON)
		) {
			return host.worker.scheduled?.(controller, env, ctx);
		}

		const runJobScheduler = async () => {
			const invocation = await createInvocation(env, ctx);

			try {
				await setupJobScheduler().run(await invocation.getServiceContext(), {
					scheduledAt: new Date(controller.scheduledTime),
				});
			} finally {
				await invocation.destroy();
			}
		};

		ctx.waitUntil(runJobScheduler());
		if (host?.schedule === "shared") {
			return host.worker.scheduled?.(controller, env, ctx);
		}
	};

export default createScheduledHandler;
