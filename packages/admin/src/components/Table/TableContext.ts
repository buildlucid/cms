import type { IconTypes } from "solid-icons";
import { type Accessor, createContext } from "solid-js";

export type TableVariant = "primary" | "secondary" | "contained";

export type TablePadding = "sm" | "md";

export interface TableColumn {
	/** Matches the cells' `column` prop, and is used as the sort key. */
	key: string;
	label: string;
	/** Keep a control column visible and show its label only to screen readers. */
	hideLabel?: boolean;
	/** Pass the icon component itself so the header and visibility menu each render an instance. */
	icon?: IconTypes;
	/** Requires `queryState` on `Table.Root`. */
	sortable?: boolean;
	width?: number;
	minWidth?: number;
}

export interface TableRowReorder {
	enabled: boolean;
	count: number;
	move: (from: number, to: number) => void;
	draggingIndex: number | null;
	dropTargetIndex: number | null;
	onPointerDown: (index: number, event: PointerEvent) => void;
}

export interface TableContextValue {
	padding: Accessor<TablePadding>;
	variant: Accessor<TableVariant | undefined>;
	isSelectable: Accessor<boolean>;
	isColumnVisible: (_key: string | undefined) => boolean;
	isRowSelected: (_index: number) => boolean;
	toggleRowSelected: (_index: number) => void;
	rowReorder: TableRowReorder;
}

/** The state Table.Root shares with its rows and cells. Reading it outside Table.Root throws. */
export const TableContext = createContext<TableContextValue>();
