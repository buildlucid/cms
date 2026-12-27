import type { TranslatableCopy, Translator } from "../i18n/types.js";
import type { AnyNotificationDefinition } from "./types.js";

/** Translates a stored title for its reader, with any `titleData` from its definition. */
const translateTitle = (
	translate: Translator,
	props: {
		definition: AnyNotificationDefinition | undefined;
		title: TranslatableCopy;
		data: Record<string, unknown>;
	},
) =>
	translate(props.title, {
		data: props.definition?.titleData?.({ data: props.data, translate }),
	});

export default translateTitle;
