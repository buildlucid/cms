import { type Component, Show } from "solid-js";
import MissingValue, {
	hasDisplayValue,
} from "@/components/MissingValue/MissingValue";
import Pill, { type PillProps } from "@/components/Pill/Pill";
import TableCell from "@/components/Table/parts/TableCell";

export interface TablePillCellProps {
	/** The key of the column this cell belongs to. */
	column?: string;
	text?: string | number | null;
	/** @default "neutral" */
	variant?: PillProps["variant"];
	dot?: boolean;
	tooltip?: string;
	class?: string;
}

/** A table cell showing a pill. */
const TablePillCell: Component<TablePillCellProps> = (props) => {
	// ----------------------------------
	// Render
	return (
		<TableCell column={props.column} class={props.class} minWidth={false}>
			<Show when={hasDisplayValue(props.text)} fallback={<MissingValue />}>
				<Pill variant={props.variant} dot={props.dot} tooltip={props.tooltip}>
					{props.text}
				</Pill>
			</Show>
		</TableCell>
	);
};

export default TablePillCell;
