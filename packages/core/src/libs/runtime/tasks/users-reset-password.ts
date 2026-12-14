import z from "zod";
import resetPassword from "../../../services/users/cli/reset-password.js";
import { LucidError } from "../../../utils/errors/index.js";
import createTaskServiceContext from "./create-task-service-context.js";
import defineRuntimeTask from "./define-runtime-task.js";

const usersResetPasswordTask = defineRuntimeTask({
	input: z.object({ email: z.string() }),
	run: async (context, input) => {
		const serviceContext = createTaskServiceContext(
			context,
			await context.connect(),
		);

		const result = await resetPassword(serviceContext, { email: input.email });
		if (result.error) {
			throw new LucidError({
				message:
					serviceContext.translate.english(result.error.message) ??
					"Unknown error",
			});
		}

		return result.data;
	},
});

export default usersResetPasswordTask;
