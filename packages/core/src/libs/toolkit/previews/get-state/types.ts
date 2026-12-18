import type z from "zod";
import type {
	PreviewRuntimeState,
	PreviewSession,
} from "../../../../exports/types.js";
import type { inputSchema } from "./schema.js";

type MaybePromise<T> = T | Promise<T>;

export type ToolkitPreviewResponseHeaders = {
	/** Sets a response header on the host framework's current response. */
	set: (name: string, value: string) => MaybePromise<void>;
};

export type ToolkitPreviewsGetStateInput = z.input<typeof inputSchema>;

export type ToolkitPreviewState =
	| Extract<PreviewRuntimeState, { kind: "published" }>
	| (Extract<PreviewRuntimeState, { kind: "preview" }> & {
			entry: PreviewSession["entry"];
			/** Whether the page renders in the builder's preview frame, where editors see placeholders for empty fields. */
			builder: boolean;
	  });
