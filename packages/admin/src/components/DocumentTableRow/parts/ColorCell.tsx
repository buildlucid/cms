import { type Component, Show } from "solid-js";
import MissingValue from "@/components/MissingValue/MissingValue";
import Table from "@/components/Table/Table";

interface ColorCellProps {
	column?: string;
	value?: string | null;
	minWidth?: number;
}

const ColorCell: Component<ColorCellProps> = (props) => {
	const colorValue = () => props.value?.trim() || null;

	// ----------------------------------------
	// Render
	return (
		<Table.Cell column={props.column} minWidth={props.minWidth}>
			<Show when={colorValue()} fallback={<MissingValue />}>
				{(value) => (
					<div class="flex min-w-0 items-center gap-2" title={value()}>
						<span
							class="size-4 shrink-0 rounded-full border border-border shadow-raised"
							style={{ "background-color": value() }}
						/>
						<span class="min-w-0 truncate text-sm">{value()}</span>
					</div>
				)}
			</Show>
		</Table.Cell>
	);
};

export default ColorCell;
