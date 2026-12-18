import type { EnvironmentVariables } from "@lucidcms/core/types";
import { SCHEDULER_BINDING } from "../constants.js";
import type { SchedulerServiceStub } from "../types.js";
import isRecord from "./is-record.js";

/** A Durable Object namespace has no `wake`, while a service binding answers for any method name. */
const isSchedulerService = (value: unknown): value is SchedulerServiceStub =>
	isRecord(value) && typeof value.wake === "function";

/** Gets the deployed Worker's scheduler service, which Lucid binds as the scheduler under `--remote`, in place of its Durable Object namespace. */
const getSchedulerService = (env: EnvironmentVariables | null) => {
	const service = env?.[SCHEDULER_BINDING];
	return isSchedulerService(service) ? service : undefined;
};

export default getSchedulerService;
