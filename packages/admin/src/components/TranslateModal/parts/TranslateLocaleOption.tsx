import { type Component, Show } from "solid-js";
import RemoveValueButton from "@/components/SelectMultiple/parts/RemoveValueButton";

/** A language in the translate modal's language select, with its translation status. */
const TranslateLocaleOption: Component<{
	label: string;
	status?: string;
	removeValue?: () => void;
}> = (props) => {
	// ----------------------------------
	// Render
	return (
		<span class="flex min-w-0 w-full items-center gap-2">
			<span class="flex min-w-0 flex-col">
				<span class="truncate text-sm text-title">{props.label}</span>
				<Show when={props.status}>
					{(status) => (
						<span class="truncate text-xs text-body">{status()}</span>
					)}
				</Show>
			</span>
			<Show when={props.removeValue}>
				{(removeValue) => (
					<RemoveValueButton label={props.label} onRemove={removeValue()} />
				)}
			</Show>
		</span>
	);
};

export default TranslateLocaleOption;
