import { Dynamic, type JSX } from "@solidjs/web";
import classNames from "classnames";
import {
	type Component,
	createMemo,
	Match,
	Show,
	Switch,
	useContext,
} from "solid-js";
import {
	nextSortDirection,
	SortIndicator,
} from "@/components/QuerySort/SortIndicator";
import {
	type TableColumn,
	TableContext,
} from "@/components/Table/TableContext";
import type { QueryStateResponse } from "@/hooks/useQueryState/useQueryState";

interface TableHeaderCellProps {
	/** Head key this cell belongs to, and the sort key it reads and writes. */
	column?: string;
	label?: string;
	hideLabel?: boolean;
	icon?: TableColumn["icon"];
	queryState?: QueryStateResponse;
	sortable?: boolean;
	width?: number;
	minWidth?: number;
	class?: string;
	children?: JSX.Element;
}

const TableHeaderCell: Component<TableHeaderCellProps> = (props) => {
	// ----------------------------------------
	// State & Hooks
	const table = useContext(TableContext);

	// ----------------------------------
	// Memos
	const variant = () => table.variant() ?? "primary";
	const sortable = () => props.sortable && props.queryState !== undefined;
	const sort = createMemo(() =>
		sortable() && props.column
			? props.queryState?.sorts().get(props.column)
			: undefined,
	);
	const sortFull = () => {
		if (sort() === "asc") return "ascending";
		if (sort() === "desc") return "descending";
	};
	const label = () => (
		<>
			<Dynamic
				component={props.icon}
				size={14}
				class="shrink-0 text-icon"
				aria-hidden="true"
			/>
			{props.label}
		</>
	);

	// ----------------------------------------
	// Render
	return (
		<Show when={table.isColumnVisible(props.column)}>
			<th
				scope="col"
				data-table-header-cell
				data-column={props.column}
				class={classNames(
					"relative group/heading text-start text-xs font-medium text-muted whitespace-nowrap border-b border-line transition-colors",
					{
						"px-3": !sortable(),
						"bg-background": variant() === "primary",
						"bg-card": variant() === "secondary",
						"bg-soft": variant() === "contained",
						"hover:bg-card": sortable() && variant() === "primary",
						"hover:bg-card-hover": sortable() && variant() !== "primary",
						"first:ps-4 md:first:ps-6 last:pe-4 md:last:pe-6":
							!sortable() && table.padding() === "md",
					},
					props.class,
				)}
				style={{
					width: props.width ? `${props.width}px` : undefined,
					"min-width": props.minWidth ? `${props.minWidth}px` : undefined,
				}}
				aria-sort={sortFull()}
			>
				<Switch fallback={props.children}>
					<Match when={props.hideLabel}>
						<span class="sr-only">{props.label}</span>
					</Match>
					<Match when={props.label !== undefined && sortable()}>
						<button
							type="button"
							class={classNames(
								"flex h-10 w-full items-center gap-1.5 px-3 hover:text-title focus-visible:text-title focus-ring-inset",
								{
									"group-first/heading:ps-4 md:group-first/heading:ps-6 group-last/heading:pe-4 md:group-last/heading:pe-6":
										table.padding() === "md",
								},
							)}
							onClick={() => {
								if (props.column) {
									props.queryState?.setSort(
										props.column,
										nextSortDirection(sort()),
									);
								}
							}}
						>
							<span class="flex items-center gap-2">{label()}</span>
							<SortIndicator direction={sort()} />
						</button>
					</Match>
					<Match when={props.label !== undefined}>
						<div class="flex h-10 items-center gap-2">{label()}</div>
					</Match>
				</Switch>
			</th>
		</Show>
	);
};

export default TableHeaderCell;
