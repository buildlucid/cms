import z from "zod";
import { taskErrorSchema } from "./task-error.js";

/**
 * One line of a deployment's streamed task response, as newline-delimited JSON: each line the task
 * printed through `cliLogger` with its stream, then its result or the error that ended it. JSON
 * drops an `undefined` result, so a task that returns nothing sends a result line without one.
 */
export const taskStreamLineSchema = z.discriminatedUnion("type", [
	z.object({
		type: z.literal("output"),
		stream: z.enum(["stdout", "stderr"]),
		message: z.string(),
	}),
	z.object({ type: z.literal("result"), result: z.unknown().optional() }),
	taskErrorSchema.extend({ type: z.literal("error") }),
]);

export type TaskStreamLine = z.infer<typeof taskStreamLineSchema>;
