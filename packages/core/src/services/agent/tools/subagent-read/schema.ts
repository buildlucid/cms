import z from "zod";

export const inputSchema = z.object({
	subagentId: z.uuid().optional().meta({
		description: "Leave out to list this chat's sub-agents and their status.",
	}),
	view: z.enum(["messages", "references"]).default("messages").meta({
		description:
			"messages reads its chat; references lists the media, documents and requests linked to it.",
	}),
	messageId: z.uuid().optional().meta({
		description:
			"With messages, returns this message in character pages instead of the list.",
	}),
	after: z.number().int().nonnegative().default(0).meta({
		description: "With messages, lists messages after this position.",
	}),
	offset: z.number().int().nonnegative().default(0).meta({
		description:
			"Where to continue a message's characters, or the references list.",
	}),
});

// oxlint-disable-next-line lucid/comments -- a union would break the tool schema requirement
// Tool output schemas must be objects, so this can't be a union of the list and read shapes.
export const outputSchema = z.looseObject({});
