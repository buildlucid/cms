import type { Component } from "solid-js";
import ReorderHandle, {
	type ReorderHandleProps,
} from "@/components/DragDrop/ReorderHandle";
import TableCell from "@/components/Table/parts/TableCell";

const TableDragHandleCell: Component<ReorderHandleProps> = (props) => {
	// ----------------------------------------
	// Render
	return (
		<TableCell width={40} minWidth={false}>
			<ReorderHandle {...props} />
		</TableCell>
	);
};

export default TableDragHandleCell;
