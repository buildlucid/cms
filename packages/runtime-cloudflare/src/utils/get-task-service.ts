import type { EnvironmentVariables } from "@lucidcms/core/types";
import { TASKS_BINDING } from "../constants.js";
import type { TaskServiceStub } from "../types.js";
import isRecord from "./is-record.js";

const isTaskService = (value: unknown): value is TaskServiceStub =>
	isRecord(value) && typeof value.fetch === "function";

/** Gets the deployed Worker's task service, which Lucid binds to commands' task servers under `--remote`. */
const getTaskService = (env: EnvironmentVariables) => {
	const service = env[TASKS_BINDING];
	return isTaskService(service) ? service : undefined;
};

export default getTaskService;
