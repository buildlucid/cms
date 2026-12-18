import z from "zod";
import type { ToolkitPreviewResponseHeaders } from "./types.js";

export const inputSchema = z.object({
	url: z.union([z.url(), z.instanceof(URL)]),
	headers: z
		.custom<ToolkitPreviewResponseHeaders>(
			(value) =>
				value !== null &&
				typeof value === "object" &&
				"set" in value &&
				typeof value.set === "function",
			"Provide response headers with a set method.",
		)
		.optional(),
});
