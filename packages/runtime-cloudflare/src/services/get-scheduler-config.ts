import { LucidError } from "@lucidcms/core/runtime";
import type { LucidRole } from "@lucidcms/core/types";
import constants, {
	SCHEDULER_BINDING,
	SCHEDULER_EXPORT,
	SCHEDULER_SERVICE_EXPORT,
} from "../constants.js";
import type { DeclaredWorkerConfig, LucidWorkerConfig } from "../types.js";

/**
 * Lists the binding and exports of the job scheduler. A primary Worker exports its own, which a deployed content Worker
 * binds by its primary Worker's name, and `--remote` binds the deployed Worker's scheduler service instead.
 */
const getSchedulerConfig = (props: {
	name: string;
	role: LucidRole;
	primaryWorker?: string;
	worker?: DeclaredWorkerConfig;
	deploy?: boolean;
	remote?: boolean;
}): Pick<LucidWorkerConfig, "env" | "exports"> => {
	const env: LucidWorkerConfig["env"] = {};
	const exports: LucidWorkerConfig["exports"] = {};
	const isContent = props.role === "content";
	const schedulerWorker = isContent ? props.primaryWorker : props.name;

	if (!isContent) exports[SCHEDULER_SERVICE_EXPORT] = { type: "worker" };

	if (props.remote) {
		if (
			SCHEDULER_BINDING in (props.worker?.env ?? {}) ||
			props.worker?.exports?.[SCHEDULER_EXPORT]
		) {
			throw new LucidError({
				message: `Cannot connect "${SCHEDULER_BINDING}" with --remote. Remove the job scheduler's binding and its "${SCHEDULER_EXPORT}" export from ${constants.CONFIG_FILE}, as Lucid adds them.`,
			});
		}
		if (schedulerWorker) {
			env[SCHEDULER_BINDING] = {
				type: "worker",
				worker: schedulerWorker,
				exportName: SCHEDULER_SERVICE_EXPORT,
				dev: { remote: true },
			};
		}
		return { env, exports };
	}

	if (!isContent) {
		exports[SCHEDULER_EXPORT] = { type: "durable-object", storage: "sqlite" };
	}
	if (schedulerWorker && (!isContent || props.deploy)) {
		env[SCHEDULER_BINDING] = {
			type: "durable-object",
			worker: schedulerWorker,
			exportName: SCHEDULER_EXPORT,
		};
	}
	return { env, exports };
};

export default getSchedulerConfig;
