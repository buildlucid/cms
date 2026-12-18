import { logScopes } from "@lucidcms/core/extension";
import { logger, setupJobScheduler } from "@lucidcms/core/runtime";
import type {
	EnvironmentVariables,
	LucidBuild,
	LucidInvocation,
} from "@lucidcms/core/types";
import { DurableObject } from "cloudflare:workers";
import type {
	CloudflareExecutionContext,
	SchedulerObjectStub,
} from "../types.js";

const MINUTE_MS = 60_000;
/** How long the scheduler sleeps when it knows of no timed work. Writes wake it sooner. */
const HEARTBEAT_MS = 24 * 60 * MINUTE_MS;
/** The time of the alarm last set, which `alarm()` ticks at. */
const ALARM_KEY = "alarm";
/** The ID of the build whose code last planned the alarm, so a deploy can plan again. */
const BUILD_KEY = "build";

const getNextMinute = (time: number) =>
	(Math.floor(time / MINUTE_MS) + 1) * MINUTE_MS;

/**
 * Creates the class Cloudflare constructs for the Worker's one job scheduler object. Its alarm runs
 * a tick, then sleeps until the scheduler's next timed work, and `wake` brings it forward after
 * writes. Invariant: after any write commits outside a tick, a tick starts after that commit. In a
 * command's task server its alarm does nothing, as the server that handles requests owns the
 * scheduler.
 */
const createSchedulerObject = (
	createInvocation: (
		env: EnvironmentVariables,
		ctx: CloudflareExecutionContext,
	) => Promise<LucidInvocation>,
	/** The build this class comes from. Its ID is the object's own, as the object can briefly run older code than the Worker that calls it. */
	build: Pick<LucidBuild, "id" | "dev">,
): new (...args: never[]) => SchedulerObjectStub =>
	class LucidScheduler
		extends DurableObject<EnvironmentVariables>
		implements SchedulerObjectStub
	{
		private ticking = false;
		/** The earliest wake target that arrived while a tick ran, which caps its next alarm. */
		private wokenFor: number | undefined;

		async alarm() {
			//* Commands share local state with `lucidcms dev`, so an alarm it left can fire here. The dev
			//* server's next write wakes the scheduler again, as does its first request after a new build
			if (build.dev?.taskServer) return;

			this.ticking = true;
			try {
				const now = Date.now();
				//* Set before any other work, so a tick that dies still gets another. Its time isn't
				//* stored, so it ticks as of when it fires. Cloudflare runs one `alarm()` per object at a
				//* time, so a longer tick never overlaps the next, and the alarm it sets replaces this one
				await this.ctx.storage.setAlarm(now + MINUTE_MS);

				//* A late alarm still ticks for its own minute, but a long outage doesn't replay each one
				//* it missed
				const alarmAt = await this.ctx.storage.get<number>(ALARM_KEY);
				const tickAt =
					alarmAt !== undefined && alarmAt <= now && now - alarmAt <= MINUTE_MS
						? alarmAt
						: now;

				const due = await this.tick(new Date(tickAt));
				const next = Math.min(due, this.wokenFor ?? due);
				await this.setAlarm(next);
				logger.debug({
					message: "The job scheduler sleeps until its next tick",
					scope: logScopes.scheduler,
					data: { at: new Date(next).toISOString() },
				});
			} finally {
				this.ticking = false;
				this.wokenFor = undefined;
			}
		}

		async wake() {
			const target = getNextMinute(Date.now());
			//* Read once, as a tick can end while this wake sets the alarm
			const ticking = this.ticking;
			if (ticking) {
				this.wokenFor = Math.min(this.wokenFor ?? target, target);
			}

			const alarm = await this.ctx.storage.getAlarm();
			if (alarm === null || alarm > target) await this.setAlarm(target);

			//* A running tick picks the next alarm when it ends, which can come before the target
			if (ticking) return Date.now();
			return Math.min(alarm ?? target, target);
		}

		async ensure() {
			const [alarm, buildId] = await Promise.all([
				this.ctx.storage.getAlarm(),
				this.ctx.storage.get<string>(BUILD_KEY),
			]);
			//* Alarms outlast deploys, so a new build plans again for schedules it added or changed
			if (alarm !== null && buildId === build.id) return;

			//* Never now: isolates may skip their wakes until the next minute, so a tick that started
			//* now could end and sleep past writes they make before then
			const target = getNextMinute(Date.now());
			await Promise.all([
				this.setAlarm(alarm === null ? target : Math.min(alarm, target)),
				this.ctx.storage.put(BUILD_KEY, build.id),
			]);
		}

		private async setAlarm(time: number) {
			await Promise.all([
				this.ctx.storage.setAlarm(time),
				this.ctx.storage.put(ALARM_KEY, time),
			]);
		}

		/**
		 * Runs one tick and returns when the next should start: the next minute after a failure or for
		 * work that is already due, so it can never spin, a heartbeat when no work is known, and
		 * otherwise the work's own time.
		 */
		private async tick(scheduledAt: Date) {
			const scheduler = setupJobScheduler();

			try {
				const invocation = await createInvocation(this.env, this.ctx);
				try {
					const context = await invocation.getServiceContext();

					//* Run logs its own failures
					const ran = await scheduler.run(context, { scheduledAt });
					if (ran.error) return getNextMinute(Date.now());

					const nextRun = await scheduler.getNextRunAt(context, {
						scheduledAt,
					});
					if (nextRun.error) {
						logger.error({
							message: "The job scheduler couldn't read when it next has work",
							scope: logScopes.scheduler,
							data: {
								reason: context.translate.english(nextRun.error.message),
							},
						});
						return getNextMinute(Date.now());
					}
					if (nextRun.data === null) return Date.now() + HEARTBEAT_MS;

					const nextAt = Date.parse(nextRun.data);
					return nextAt <= Date.now() ? getNextMinute(Date.now()) : nextAt;
				} finally {
					await invocation.destroy();
				}
			} catch (error) {
				logger.error({
					message: "The job scheduler tick failed",
					scope: logScopes.scheduler,
					error,
				});
				return getNextMinute(Date.now());
			}
		}
	};

export default createSchedulerObject;
