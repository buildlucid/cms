import { dynamic, type JSX } from "@solidjs/web";
import { createMemo, createUniqueId, Show } from "solid-js";
import Checkbox from "@/components/Checkbox/Checkbox";
import type { TableSelection } from "@/hooks/useTableSelection/useTableSelection";
import T from "@/translations";

/** The checkbox applies only to eligible items on this page of its own grid. */
const MediaGridHeader = <Item extends { id: number }>(props: {
	title: string;
	heading?: "h2" | "p";
	selectLabel: string;
	items: Item[];
	selection: Pick<TableSelection<Item>, "isSelected" | "set">;
	disabled?: boolean;
}): JSX.Element => {
	// ----------------------------------------
	// State & Hooks
	const id = createUniqueId();

	// ----------------------------------------
	// Memos
	const count = createMemo(
		() => props.items.filter(props.selection.isSelected).length,
	);
	const checked = () => count() === props.items.length;
	const Heading = dynamic(() => props.heading ?? "h2");

	// ----------------------------------------
	// Render
	return (
		<div class="mb-3 flex min-h-7 items-center justify-between gap-3">
			<Heading class="text-sm font-medium text-title">{props.title}</Heading>
			<Show when={props.items.length > 0}>
				<Checkbox
					id={id}
					label={T()("media.select.all")}
					aria-label={props.selectLabel}
					value={checked()}
					indeterminate={count() > 0 && !checked()}
					disabled={props.disabled}
					onChange={() => props.selection.set(props.items, !checked())}
				/>
			</Show>
		</div>
	);
};

export default MediaGridHeader;
