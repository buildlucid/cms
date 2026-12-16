import type { Component } from "solid-js";
import ActionMenu, {
	type ActionMenuProps,
} from "@/components/ActionMenu/ActionMenu";
import TableCell from "@/components/Table/parts/TableCell";
import T from "@/translations";

interface TableActionMenuCellProps {
	index: number;
	actions: ActionMenuProps["actions"];
}

const TableActionMenuCell: Component<TableActionMenuCellProps> = (props) => {
	// ----------------------------------------
	// Render
	return (
		<TableCell
			minWidth={false}
			class="table-actions bg-inherit pointer-events-none"
		>
			<ActionMenu
				aria-label={T()("tables.row.actions", { number: props.index + 1 })}
				variant="ghost"
				size="xs"
				actions={props.actions}
			/>
		</TableCell>
	);
};

export default TableActionMenuCell;
