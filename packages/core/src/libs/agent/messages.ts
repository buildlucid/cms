import z from "zod";
import {
	agentMessageContextPartSchema,
	agentParentPartSchema,
	agentReferencePartSchema,
	agentRoutinePartSchema,
	agentScreenPartSchema,
	agentTextPartSchema,
	agentToolDetailsSchema,
	agentWidgetSchema,
} from "../../schemas/agent.js";

/** Stored message parts, which keep full tool values for recovery, audit and model context. */
export const agentMessagePartSchema = z.discriminatedUnion("type", [
	agentTextPartSchema,
	agentReferencePartSchema,
	agentScreenPartSchema,
	agentRoutinePartSchema,
	agentParentPartSchema,
	agentToolDetailsSchema.extend({
		/** Reconstruct the model's execute call without changing the tool the user saw. */
		wrapped: z.literal(true).optional(),
	}),
	agentWidgetSchema,
	agentMessageContextPartSchema,
]);

export type StoredAgentMessagePart = z.output<typeof agentMessagePartSchema>;

export type StoredToolPart = Extract<StoredAgentMessagePart, { type: "tool" }>;

/** A widget waiting on, or holding, a person's answer to a tool's interaction. */
export const agentInteractiveWidgetSchema = agentWidgetSchema.required({
	interaction: true,
});
