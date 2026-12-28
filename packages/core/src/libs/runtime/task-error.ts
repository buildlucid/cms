import z from "zod";
import { LucidError } from "../../utils/errors/index.js";

/** A task's failure as its route sends it, with the stack left out for a `LucidError`, which explains itself. */
export const taskErrorSchema = z.object({
	message: z.string(),
	stack: z.string().optional(),
});

export type TaskErrorData = z.infer<typeof taskErrorSchema>;

/** Describes a task's failure for the command that asked for it. */
export const describeTaskError = (error: unknown): TaskErrorData =>
	error instanceof Error
		? {
				message: error.message,
				stack: error instanceof LucidError ? undefined : error.stack,
			}
		: { message: String(error) };

/** Turns a described failure back into an error. Unexpected errors keep the runtime's stack, so the command shows where they came from. */
export const restoreTaskError = (data: TaskErrorData): Error => {
	if (!data.stack) return new LucidError({ message: data.message });

	const error = new Error(data.message);
	error.stack = data.stack;
	return error;
};
