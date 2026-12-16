import classNames from "classnames";
import { type Component, Show } from "solid-js";
import ExpandableText from "@/components/ExpandableText/ExpandableText";
import MissingValue, {
	hasDisplayValue,
} from "@/components/MissingValue/MissingValue";
import TableCell from "@/components/Table/parts/TableCell";

export interface TableTextCellProps {
	/** The key of the column this cell belongs to. */
	column?: string;
	text?: string | number | null;
	/**
	 * Truncates the text after this many lines. The full text shows on hover.
	 * @default 2
	 */
	maxLines?: 1 | 2 | 3 | 4;
	/** Let readers expand clipped plain text that has no separate details view. */
	expandable?: boolean;
	href?: string;
	width?: number;
	/** Pass `false` to remove the default minimum width. */
	minWidth?: number | false;
	class?: string;
}

const TableTextCell: Component<TableTextCellProps> = (props) => {
	// ----------------------------------
	// Memos
	const maxLines = () => props.maxLines ?? 2;

	// ----------------------------------
	// Render helpers
	const label = () => (
		<span
			class={classNames("text-sm wrap-anywhere", {
				"line-clamp-1": maxLines() === 1,
				"line-clamp-2": maxLines() === 2,
				"line-clamp-3": maxLines() === 3,
				"line-clamp-4": maxLines() === 4,
			})}
			title={props.text != null ? String(props.text) : undefined}
		>
			{props.text}
		</span>
	);

	// ----------------------------------
	// Render
	return (
		<TableCell
			column={props.column}
			width={props.width}
			minWidth={props.minWidth}
			class={props.class}
		>
			<Show when={hasDisplayValue(props.text)} fallback={<MissingValue />}>
				<Show
					when={props.href}
					fallback={
						<Show when={props.expandable} fallback={label()}>
							<ExpandableText text={String(props.text)} lines={maxLines()} />
						</Show>
					}
				>
					{(href) => (
						<a
							href={href()}
							class="flex min-h-6 min-w-0 items-center rounded-sm hover:text-title focus-ring pointer-coarse:min-h-8"
						>
							{label()}
						</a>
					)}
				</Show>
			</Show>
		</TableCell>
	);
};

export default TableTextCell;
