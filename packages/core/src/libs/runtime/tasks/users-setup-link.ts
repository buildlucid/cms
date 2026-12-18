import z from "zod";
import createLink from "../../../services/auth/setup/create-link.js";
import { LucidError } from "../../../utils/errors/index.js";
import createTaskServiceContext from "./create-task-service-context.js";
import defineRuntimeTask from "./define-runtime-task.js";

/** Creates a setup link for the first account, replacing any earlier one. Returns nothing once an account exists. */
const usersSetupLinkTask = defineRuntimeTask({
	input: z.object({}),
	run: async (context) => {
		const serviceContext = createTaskServiceContext(
			context,
			await context.connect(),
		);

		const result = await createLink(serviceContext);
		if (result.error) {
			throw new LucidError({
				message:
					serviceContext.translate.english(result.error.message) ??
					"Unknown error",
			});
		}

		return result.data.status === "created" ? result.data.link : undefined;
	},
});

export default usersSetupLinkTask;
