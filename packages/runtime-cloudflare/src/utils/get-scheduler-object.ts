import { LucidError } from "@lucidcms/core/runtime";
import type { EnvironmentVariables } from "@lucidcms/core/types";
import constants, { SCHEDULER_BINDING } from "../constants.js";
import type { SchedulerNamespace } from "../types.js";

/** Gets the Worker's one job scheduler Durable Object, from the namespace Lucid binds to primary Workers. */
const getSchedulerObject = (env: EnvironmentVariables | null) => {
	const namespace = env?.[SCHEDULER_BINDING] as SchedulerNamespace | undefined;
	if (!namespace) {
		throw new LucidError({
			message: `The job scheduler needs the "${SCHEDULER_BINDING}" Durable Object binding, which Lucid adds to primary Workers' config.`,
		});
	}

	return namespace.get(namespace.idFromName(constants.SCHEDULER_OBJECT_NAME));
};

export default getSchedulerObject;
