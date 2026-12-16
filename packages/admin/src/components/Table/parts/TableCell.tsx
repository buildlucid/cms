import type { JSX } from "@solidjs/web";
import classNames from "classnames";
import { type Component, Show, useContext } from "solid-js";
import { TableContext } from "@/components/Table/TableContext";

export interface TableCellProps {
	/** The key of the column this cell belongs to. */
	column?: string;
	width?: number;
	/** Pass `false` to remove the default minimum width. */
	minWidth?: number | false;
	class?: string;
	children?: JSX.Element;
}

/** A table cell for any content. */
const TableCell: Component<TableCellProps> = (props) => {
	// ----------------------------------------
	// State & Hooks
	const table = useContext(TableContext);

	// ----------------------------------------
	// Render
	return (
		<Show when={table.isColumnVisible(props.column)}>
			<td
				data-table-cell
				data-column={props.column}
				class={classNames(
					"relative px-3 after:content-[''] after:border-b after:border-line after:block after:left-0 after:right-0 after:absolute after:bottom-0",
					{
						"first:ps-4 md:first:ps-6 last:pe-4 md:last:pe-6":
							table.padding() === "md",
					},
					props.class,
				)}
				style={{
					width: props.width ? `${props.width}px` : undefined,
					"min-width": props.minWidth ? `${props.minWidth}px` : undefined,
				}}
			>
				<div
					class={classNames(
						"min-h-14 py-2 text-sm text-subtitle flex items-center",
						{
							"w-full":
								typeof props.minWidth === "number" || props.width !== undefined,
							"w-full min-w-30":
								props.width === undefined && props.minWidth === undefined,
						},
					)}
				>
					{props.children}
				</div>
			</td>
		</Show>
	);
};

export default TableCell;
