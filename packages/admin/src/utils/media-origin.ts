import type { MediaOrigin } from "@types";
import T from "@/translations";

export const mediaOriginLabels = {
	human: "common.human",
	ai_generated: "media.origin.ai.generated",
	ai_modified: "media.origin.ai.modified",
} satisfies Record<MediaOrigin, string>;

/** Origin choices shared by uploads, the library and the picker. */
export const mediaOriginOptions = () =>
	(["human", "ai_generated", "ai_modified"] as const).map((value) => ({
		value,
		label: T()(mediaOriginLabels[value]),
	}));
