import type { JSX } from "@solidjs/web";
import classNames from "classnames";
import {
	createEffect,
	createMemo,
	createSignal,
	flush,
	For,
	onCleanup,
	onSettled,
	Repeat,
	Show,
} from "solid-js";
import { useReorderDrag } from "@/components/DragDrop/useReorderDrag";
import TableColumnToggle from "@/components/Table/parts/TableColumnToggle";
import TableHeaderCell from "@/components/Table/parts/TableHeaderCell";
import TableLoadingRow from "@/components/Table/parts/TableLoadingRow";
import TableSelectAction from "@/components/Table/parts/TableSelectAction";
import TableSelectionCell from "@/components/Table/parts/TableSelectionCell";
import { readRowHeight, rememberRowHeight } from "@/components/Table/rowHeight";
import {
	tableSelectionActions,
	type TableSelectionProps,
} from "@/components/Table/selection";
import {
	type TableColumn,
	TableContext,
	type TableContextValue,
	type TablePadding,
	type TableRowReorder,
	type TableVariant,
} from "@/components/Table/TableContext";
import type { QueryStateResponse } from "@/hooks/useQueryState/useQueryState";
import type { TableRowId } from "@/hooks/useTableSelection/useTableSelection";
import useUserPreference from "@/hooks/useUserPreference/useUserPreference";
import userPreferencesStore from "@/store/userPreferencesStore/userPreferencesStore";
import T from "@/translations";
import { prefersReducedMotion } from "@/utils/motion";

export interface TableRootProps<
	TRow extends { id: TableRowId },
> extends TableSelectionProps<TRow> {
	/** Unique ID used to remember hidden columns and scroll position. */
	id: string;
	rowCount: number;
	/** The rows, in render order. Required for selection. */
	data?: readonly TRow[];
	columns: TableColumn[];
	/** Adds a header menu with these actions above any column choices. */
	menuItems?: JSX.Element;
	/** Required for sortable columns. */
	queryState?: QueryStateResponse;
	/**
	 * Shows initial skeleton rows without affecting layout height. Fills available space and clips
	 * excess rows.
	 */
	loading?: boolean;
	/** Dims retained rows while a page, sort or filter change loads. */
	stale?: boolean;
	/** Fallback loading height in rows when no parent height is available. @default 5 */
	loadingRows?: number;
	caption?: string;
	/** @default "md" */
	padding?: TablePadding;
	/** Use `secondary` in a drawer panel and `contained` inside an existing card. @default "primary" */
	variant?: TableVariant;
	/** Adds handles to reorder rows by touch, keyboard or drag. Requires `onReorder`. */
	reorderable?: boolean;
	onReorder?: (
		_dragIndex: number,
		_targetIndex: number,
	) => void | Promise<void>;
	/** Applied to the scroll container. */
	class?: string;
	children: JSX.Element;
}

const tableScrollPositions = new Map<string, number>();
/** Header height including its border, reserved above loading rows. */
const HEADER_HEIGHT = 41;
//* only one table can own the shared selection bar
const [selectionOwner, setSelectionOwner] = createSignal<symbol>();

/** The table, which holds its columns, rows and shared state. */
const TableRoot = <TRow extends { id: TableRowId }>(
	props: TableRootProps<TRow>,
): JSX.Element => {
	// ----------------------------------------
	// State & Hooks
	const [scrollable, setScrollable] = createSignal(false);
	const [moreColumns, setMoreColumns] = createSignal(false);
	let overflowRef: HTMLDivElement | undefined;
	let bodyRef: HTMLTableSectionElement | undefined;

	const selectionKey = Symbol();
	const reorder = useReorderDrag();
	const [dragIndex, setDragIndex] = createSignal<number | null>(null);
	const [dropTargetIndex, setDropTargetIndex] = createSignal<number | null>(
		null,
	);
	const [hiddenColumns, setHiddenColumns] = useUserPreference({
		value: () => userPreferencesStore.getHiddenTableColumns(props.id),
		setValue: (value) =>
			userPreferencesStore.setHiddenTableColumns(props.id, value),
		defaultValue: () => [],
	});

	// ----------------------------------------
	// Memos
	const canScroll = () => scrollable() && !props.loading;
	//* Control columns stay visible, including a drawer's row selector.
	const canHideColumn = (column: TableColumn) =>
		!!column.label && !column.hideLabel;
	const hiddenColumnKeys = createMemo(() => {
		const hidden = new Set(hiddenColumns());
		for (const column of props.columns) {
			if (!canHideColumn(column)) hidden.delete(column.key);
		}
		//* A saved preference can hide every field when the columns change between views.
		const fields = props.columns.filter(canHideColumn);
		if (fields[0] && fields.every((field) => hidden.has(field.key))) {
			hidden.delete(fields[0].key);
		}
		return hidden;
	});
	const toggleableColumns = createMemo(() =>
		props.columns.flatMap((column, index) => {
			if (!canHideColumn(column)) return [];
			return [
				{
					index,
					label: column.label,
					icon: column.icon,
					include: !hiddenColumnKeys().has(column.key),
				},
			];
		}),
	);
	const onlyVisibleColumn = createMemo(() => {
		const visible = toggleableColumns().filter((column) => column.include);
		return visible.length === 1 ? visible[0]?.index : undefined;
	});

	// ----------------------------------------
	// Functions
	const toggleInclude = (index: number) => {
		const columnKey = props.columns[index]?.key;
		if (!columnKey || index === onlyVisibleColumn()) return;

		const nextHidden = new Set(hiddenColumns());
		if (nextHidden.has(columnKey)) nextHidden.delete(columnKey);
		else nextHidden.add(columnKey);
		setHiddenColumns(Array.from(nextHidden));
	};
	const updateOverflow = () => {
		if (!overflowRef) return;
		const distance = overflowRef.scrollWidth - overflowRef.clientWidth;
		setScrollable(distance > 1);
		setMoreColumns(distance - Math.abs(overflowRef.scrollLeft) > 1);
	};
	const restoreScrollPosition = (id: string) => {
		const scrollLeft = tableScrollPositions.get(id);
		if (scrollLeft === undefined) return;

		requestAnimationFrame(() => {
			if (!overflowRef) return;

			overflowRef.scrollLeft = scrollLeft;
		});
	};

	// ----------------------------------------
	// Callbacks
	//* the header checkbox only covers the current page
	const onSelectChange = () => {
		if (props.loading) return;
		props.selection?.set(props.data ?? [], !allSelected());
	};

	// ----------------------------------------
	// Row Reorder
	const rowReorderEnabled = createMemo(
		() => props.rowCount > 1 && !!props.reorderable && !!props.onReorder,
	);
	const onRowPointerDown = (index: number, event: PointerEvent) => {
		if (!rowReorderEnabled() || !bodyRef) return;
		reorder(event, {
			onStart: () => {
				setDragIndex(index);
				setDropTargetIndex(index);
			},
			onEnd: onRowDragEnd,
			root: bodyRef,
			selector: "[data-reorder-index]",
			onTarget: (row) =>
				setDropTargetIndex(row ? Number(row.dataset.reorderIndex) : null),
		});
	};
	const onRowDragEnd = (dropped: boolean) => {
		const from = dragIndex();
		const to = dropTargetIndex();

		if (!dropped || from === null || to === null || from === to) {
			setDragIndex(null);
			setDropTargetIndex(null);
			return;
		}

		const updateRows = () => {
			setDragIndex(null);
			setDropTargetIndex(null);
			void props.onReorder?.(from, to);
			//* the view transition captures the DOM when this returns
			flush();
		};

		if ("startViewTransition" in document && !prefersReducedMotion()) {
			document.startViewTransition(updateRows);
			return;
		}

		updateRows();
	};

	const rowReorder: TableRowReorder = {
		get enabled() {
			return rowReorderEnabled();
		},
		get count() {
			return props.rowCount;
		},
		move: (from, to) => {
			void props.onReorder?.(from, to);
			queueMicrotask(() => {
				bodyRef?.rows[to]
					?.querySelector<HTMLElement>("[data-reorder-handle]")
					?.focus();
			});
		},
		get draggingIndex() {
			return dragIndex();
		},
		get dropTargetIndex() {
			return dropTargetIndex();
		},
		onPointerDown: onRowPointerDown,
	};

	// ----------------------------------------
	// Memos
	const actions = createMemo(() => tableSelectionActions(props));
	const isSelectable = createMemo(
		() =>
			props.selectable !== false &&
			props.selection !== undefined &&
			actions().length > 0,
	);
	const padding = createMemo<TablePadding>(() => props.padding ?? "md");
	const allSelected = createMemo(() => {
		const selection = props.selection;
		if (!selection || !props.data?.length) return false;
		return props.data.every((row) => selection.isSelected(row));
	});
	const partiallySelected = createMemo(
		() =>
			!allSelected() &&
			props.data?.some((row) => props.selection?.isSelected(row)),
	);
	const selectedCount = createMemo(() => props.selection?.count() ?? 0);
	const loadingRowHeight = createMemo(() => readRowHeight(props.id));
	//* enough rows to fill the screen, as the table clips the ones that don't fit
	const loadingRowCount = createMemo(() =>
		Math.ceil(window.innerHeight / loadingRowHeight()),
	);

	const context: TableContextValue = {
		padding,
		variant: () => props.variant,
		isSelectable,
		isColumnVisible: (key) => {
			if (key === undefined) return true;
			return !hiddenColumnKeys().has(key);
		},
		isRowSelected: (index) => {
			const row = props.data?.[index];
			return row !== undefined && (props.selection?.isSelected(row) ?? false);
		},
		toggleRowSelected: (index) => {
			const row = props.data?.[index];
			if (row) props.selection?.toggle(row);
		},
		rowReorder,
	};

	// ----------------------------------------
	// Effects
	createEffect(
		() => [props.id, props.rowCount, props.loading] as const,
		([id]) => {
			restoreScrollPosition(id);
		},
	);
	//* loading rows match the height real rows had, so the lines don't move when
	//* data lands. Watched for size, as cells can fill in after their rows render
	onSettled(() => {
		if (!bodyRef || !overflowRef) return;

		const observer = new ResizeObserver(() => {
			updateOverflow();
			if (props.loading || props.rowCount === 0 || !bodyRef) return;

			const heights = Array.from(
				bodyRef.rows,
				(row) => row.offsetHeight,
			).filter((height) => height > 0);
			if (heights.length > 0) {
				rememberRowHeight(props.id, Math.min(...heights));
			}
		});
		observer.observe(bodyRef);
		observer.observe(overflowRef);
		return () => observer.disconnect();
	});
	createEffect(
		() => (isSelectable() ? undefined : props.selection),
		(selection) => {
			selection?.clear();
		},
	);
	createEffect(selectedCount, (count) => {
		if (count > 0) setSelectionOwner(selectionKey);
	});
	//* Another table can take ownership. A remount can reclaim its saved selection.
	createEffect(
		() => {
			const owner = selectionOwner();
			return owner !== undefined && owner !== selectionKey
				? props.selection
				: undefined;
		},
		(selection) => {
			selection?.clear();
		},
	);
	onCleanup(() => {
		if (selectionOwner() === selectionKey) setSelectionOwner(undefined);
	});

	// ----------------------------------------
	// Render
	return (
		<TableContext value={context}>
			{/* Table */}
			<div
				data-table
				data-more-columns={moreColumns() && !props.loading ? "true" : undefined}
				role={canScroll() ? "group" : undefined}
				tabindex={canScroll() ? 0 : undefined}
				aria-label={
					canScroll() ? (props.caption ?? T()("tables.scroll")) : undefined
				}
				class={classNames(
					"w-full scrollbar focus-ring-inset",
					{
						"overflow-x-auto": !props.loading,
						//* fills the room its parent has and clips the loading rows, which sit out of flow
						"relative flex-1 basis-0 overflow-hidden": props.loading,
						"bg-card": props.variant === "contained",
					},
					props.class,
				)}
				style={{
					"min-height": props.loading
						? `${(props.loadingRows ?? 5) * loadingRowHeight() + HEADER_HEIGHT}px`
						: undefined,
				}}
				ref={overflowRef}
				onFocusIn={({ target }) => {
					//* Browsers can leave a focused cell behind the pinned actions if it is partly visible.
					if (!canScroll() || !(target instanceof HTMLElement)) return;
					if (
						!target.matches(":focus-visible") ||
						!target.closest("th:not(.table-actions),td:not(.table-actions)")
					) {
						return;
					}
					target.scrollIntoView({ inline: "nearest", block: "nearest" });
				}}
				onScroll={() => {
					if (!overflowRef) return;
					tableScrollPositions.set(props.id, overflowRef.scrollLeft);
					updateOverflow();
				}}
			>
				<table
					class={classNames(
						"w-full table h-auto border-separate border-spacing-0",
						{
							"absolute inset-x-0 top-0": props.loading,
						},
					)}
				>
					<Show when={props.caption}>
						<caption class="caption-bottom border-t border-line p-3 text-start text-ui text-body">
							{props.caption}
						</caption>
					</Show>
					<thead>
						<tr>
							<Show when={rowReorderEnabled()}>
								<TableHeaderCell
									class="w-10"
									hideLabel
									label={T()("common.change.order")}
								/>
							</Show>
							<Show when={isSelectable()}>
								<TableSelectionCell
									type="th"
									value={allSelected()}
									indeterminate={partiallySelected()}
									onChange={onSelectChange}
								/>
							</Show>
							<For keyed={false} each={props.columns}>
								{(head) => (
									<TableHeaderCell
										column={head().key}
										label={head().label}
										hideLabel={head().hideLabel}
										icon={head().icon}
										queryState={props.queryState}
										width={head().width}
										minWidth={head().minWidth}
										sortable={head().sortable}
									/>
								)}
							</For>
							<TableHeaderCell class="table-actions">
								<TableColumnToggle
									columns={toggleableColumns()}
									onlyVisible={onlyVisibleColumn()}
									//* Menu items need the open panel's context. Don't build them to check for a slot.
									renderMenuItems={
										"menuItems" in props ? () => props.menuItems : undefined
									}
									onToggle={toggleInclude}
								/>
							</TableHeaderCell>
						</tr>
					</thead>
					<tbody
						ref={bodyRef}
						class={classNames("transition-opacity", {
							"list-stale": props.stale && !props.loading,
							"cursor-grabbing select-none": dragIndex() !== null,
						})}
						aria-busy={props.loading || props.stale ? "true" : undefined}
					>
						<Show
							when={!props.loading}
							fallback={
								<Repeat count={loadingRowCount()}>
									{() => (
										<TableLoadingRow
											columns={props.columns.map((head) => head.key)}
											hasReorderColumn={rowReorderEnabled()}
											height={loadingRowHeight()}
										/>
									)}
								</Repeat>
							}
						>
							{props.children}
						</Show>
					</tbody>
				</table>
			</div>
			<Show when={isSelectable() && props.selection}>
				{(selection) => (
					<TableSelectAction selection={selection()} actions={actions()} />
				)}
			</Show>
		</TableContext>
	);
};

export default TableRoot;
