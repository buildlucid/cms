import type { Agent } from "@types";
import classnames from "classnames";
import { TbOutlineArrowRight } from "solid-icons/tb";
import { type Component, Show } from "solid-js";
import { translateAdminCopy } from "@/translations";

const AgentSuggestionButton: Component<{
	suggestion: Agent["suggestions"][number];
	disabled: boolean;
	/** A one-line row with the title alone rather than a card, for a list that draws its own box, eg. in the narrow agent panel. */
	compact?: boolean;
	onSelect: () => void;
}> = (props) => {
	// ----------------------------------------
	// Render
	return (
		<li>
			<button
				type="button"
				disabled={props.disabled}
				onClick={props.onSelect}
				class={classnames(
					"group flex h-full w-full items-center gap-3 text-start transition-colors enabled:hover:bg-card-hover disabled:cursor-not-allowed disabled:opacity-50",
					props.compact
						? "px-3.5 py-3 focus-ring-inset"
						: "rounded-xl border border-border bg-card/60 px-3.5 py-3 focus-ring-inset enabled:hover:border-body/25 @lg/ask:p-4",
				)}
			>
				<span class="flex min-w-0 flex-1 flex-col gap-0.5">
					<span
						class={classnames(
							"text-sm text-title",
							props.compact ? "truncate" : "wrap-anywhere font-medium",
						)}
					>
						<bdi>{translateAdminCopy(props.suggestion.label)}</bdi>
					</span>
					<Show when={!props.compact}>
						<span class="wrap-anywhere text-ui leading-5 text-muted">
							<bdi>{translateAdminCopy(props.suggestion.description)}</bdi>
						</span>
					</Show>
				</span>
				<TbOutlineArrowRight
					size={14}
					aria-hidden="true"
					class="shrink-0 text-icon transition-colors group-enabled:group-hover:text-icon-hover group-focus-visible:text-icon-hover rtl:rotate-180"
				/>
			</button>
		</li>
	);
};

export default AgentSuggestionButton;
