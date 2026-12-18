import type z from "zod";
import type { RuntimeTaskContext } from "./types.js";

/**
 * Creates a runtime task whose `run` accepts parsed input and `execute` parses raw requests, leaving
 * approval prompts and resubmission to commands. A `local` task always runs where its command
 * runs, never in the deployment `--remote` sends other tasks to.
 */
const defineRuntimeTask = <Input extends z.ZodType, Result>(task: {
	input: Input;
	local?: boolean;
	run: (context: RuntimeTaskContext, input: z.output<Input>) => Promise<Result>;
}) => ({
	input: task.input,
	local: task.local ?? false,
	run: task.run,
	execute: (context: RuntimeTaskContext, input: unknown) =>
		task.run(context, task.input.parse(input)),
});

export default defineRuntimeTask;
