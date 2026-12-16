import { type Component, Show } from "solid-js";
import ExpandableText from "@/components/ExpandableText/ExpandableText";
import type { MediaGenerationSettings } from "../types";
import { generationSummary } from "../utils/generation-details";

/** The prompt or script a generation was made from, clamped to two lines. */
const GenerationSummary: Component<{
	id: string;
	settings: MediaGenerationSettings;
}> = (props) => {
	// -----------------------------
	// Render
	return (
		<Show when={generationSummary(props.settings)}>
			{(summary) => (
				<div class="min-w-0 rounded-lg border border-border bg-background p-3 whitespace-pre-line text-body">
					<ExpandableText id={`${props.id}-description`} text={summary()} />
				</div>
			)}
		</Show>
	);
};

export default GenerationSummary;
