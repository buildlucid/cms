import classNames from "classnames";
import { type Component, For, Show, useContext } from "solid-js";
import TableCell from "@/components/Table/parts/TableCell";
import {
	type TableColumn,
	TableContext,
} from "@/components/Table/TableContext";

interface TableLoadingRowProps {
	/** Uses the same visible columns and sizes as the header. */
	columns: TableColumn[];
	hasReorderColumn: boolean;
	/** The row's height in pixels, matching the table's real rows. */
	height: number;
}

const TableLoadingRow: Component<TableLoadingRowProps> = (props) => {
	// ----------------------------------------
	// State & Hooks
	const table = useContext(TableContext);

	// ----------------------------------------
	// Render
	return (
		<tr
			aria-hidden="true"
			style={{ height: `${props.height}px` }}
			class={classNames({
				"bg-background":
					table.variant() === "primary" || table.variant() === undefined,
				"bg-card":
					table.variant() === "secondary" || table.variant() === "contained",
			})}
		>
			<Show when={props.hasReorderColumn}>
				<TableCell width={40} minWidth={false}>
					<div class="w-full h-5 skeleton" />
				</TableCell>
			</Show>
			<Show when={table.isSelectable()}>
				<TableCell width={1} class="pe-1.5">
					<div class="w-full h-5 skeleton" />
				</TableCell>
			</Show>
			<For each={props.columns}>
				{(column) => (
					<TableCell
						column={column.key}
						width={column.width}
						minWidth={column.minWidth}
					>
						<div class="w-full h-5 skeleton" />
					</TableCell>
				)}
			</For>
			<TableCell minWidth={false} class="table-actions">
				<div class="w-full h-5 skeleton" />
			</TableCell>
		</tr>
	);
};

export default TableLoadingRow;
