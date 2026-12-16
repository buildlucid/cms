import { type Component, Show } from "solid-js";

/** Keep multi-value cells compact without losing the full set of names. */
const TableValueList: Component<{
	labels: string[];
	limit: number;
}> = (props) => {
	// ----------------------------------------
	// Render
	return (
		<span
			class="flex min-w-0 max-w-60 items-center gap-2"
			title={props.labels.join(", ")}
		>
			<span class="line-clamp-2 wrap-anywhere">
				{props.labels.slice(0, props.limit).join(", ")}
			</span>
			<Show when={props.labels.length > props.limit}>
				<span class="shrink-0 text-xs text-body" aria-hidden="true">
					+{props.labels.length - props.limit}
				</span>
				<span class="sr-only">
					{", "}
					{props.labels.slice(props.limit).join(", ")}
				</span>
			</Show>
		</span>
	);
};

export default TableValueList;
