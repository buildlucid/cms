import { type Component, createUniqueId, Show } from "solid-js";
import Checkbox from "@/components/Checkbox/Checkbox";
import TableCell from "@/components/Table/parts/TableCell";
import TableHeaderCell from "@/components/Table/parts/TableHeaderCell";
import T from "@/translations";

type TableSelectionCellProps = {
	/** Head key this cell belongs to, when the table declares one for it. */
	column?: string;
	value: boolean;
	onChange: (_value: boolean) => void;
	disabled?: boolean;
} & ({ type: "td"; index: number } | { type: "th"; indeterminate?: boolean });

const TableSelectionCell: Component<TableSelectionCellProps> = (props) => {
	// ----------------------------------------
	// State & Hooks
	const id = createUniqueId();

	// ----------------------------------------
	// Render
	const checkbox = () => (
		<Checkbox
			aria-label={
				props.type === "th"
					? T()("tables.select.page")
					: T()("tables.select.row", { number: props.index + 1 })
			}
			id={`table-select-${id}`}
			value={props.value}
			indeterminate={props.type === "th" && props.indeterminate}
			onChange={props.onChange}
			disabled={props.disabled}
		/>
	);
	return (
		<Show
			when={props.type === "th"}
			fallback={
				<TableCell column={props.column} width={1} class="pe-1.5">
					{checkbox()}
				</TableCell>
			}
		>
			<TableHeaderCell column={props.column} width={1} class="pe-1.5">
				{checkbox()}
			</TableHeaderCell>
		</Show>
	);
};

export default TableSelectionCell;
