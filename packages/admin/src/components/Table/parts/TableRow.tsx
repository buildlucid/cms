import { useNavigate, usePreloadRoute } from "@solidjs/router";
import type { JSX } from "@solidjs/web";
import classNames from "classnames";
import {
	type Component,
	createMemo,
	onCleanup,
	Show,
	useContext,
} from "solid-js";
import type { ActionMenuProps } from "@/components/ActionMenu/ActionMenu";
import TableActionMenuCell from "@/components/Table/parts/TableActionMenuCell";
import TableDragHandleCell from "@/components/Table/parts/TableDragHandleCell";
import TableSelectionCell from "@/components/Table/parts/TableSelectionCell";
import { TableContext } from "@/components/Table/TableContext";
import { adminLinkPath } from "@/utils/navigation";
import { checkPermission } from "@/utils/permission-requirement";

//* long enough that sweeping the pointer down a table doesn't preload every row
const PRELOAD_DELAY_MS = 100;

const isRowClick = (event: MouseEvent) => {
	const { target, currentTarget } = event;
	//* A portaled menu belongs to the row in Solid's event tree, but acts independently.
	if (
		event.defaultPrevented ||
		!(target instanceof Element) ||
		!(currentTarget instanceof Element) ||
		!currentTarget.contains(target) ||
		target.closest(
			"a, button, input, select, textarea, [role=button], [contenteditable=true]",
		)
	) {
		return false;
	}
	//* Selecting text to copy it should not open the record.
	const selection = window.getSelection();
	return (
		!selection ||
		selection.isCollapsed ||
		!currentTarget.contains(selection.anchorNode)
	);
};

export interface TableRowProps {
	/** The row's position, starting from 0. */
	index: number;
	/** A row click falls back to the first available link or button. Destructive actions stay in the menu. */
	actions?: ActionMenuProps["actions"];
	href?: string;
	onOpen?: () => void;
	onClick?: () => void;
	/** A picker controls its own "select" column when the table has no bulk actions. */
	selection?: {
		selected: boolean;
		onChange: () => void;
		disabled?: boolean;
	};
	/** Highlights the row. */
	current?: boolean;
	viewTransitionName?: string;
	class?: string;
	children: JSX.Element;
}

const TableRow: Component<TableRowProps> = (props) => {
	// ----------------------------------------
	// State / Hooks
	const navigate = useNavigate();
	const preloadRoute = usePreloadRoute();
	const table = useContext(TableContext);
	let preloadTimeout: ReturnType<typeof setTimeout> | undefined;

	// ----------------------------------------
	// Memos
	const rowAction = createMemo(() =>
		props.actions?.find(
			(item) =>
				!item.excludeFromRowClick &&
				item.show !== false &&
				!item.disabled &&
				!item.loading &&
				item.variant !== "danger" &&
				((item.type === "button" && item.onClick) ||
					(item.type === "link" && item.href)) &&
				checkPermission(item.permission).permitted,
		),
	);

	const choice = () => (table.isSelectable() ? undefined : props.selection);
	const action = () => choice()?.onChange ?? props.onClick;
	const href = createMemo(() =>
		action() ? undefined : (props.href ?? rowAction()?.href),
	);

	// ----------------------------------------
	// Functions
	const openLink = (link: string, event: MouseEvent) => {
		if (
			event.button === 1 ||
			event.metaKey ||
			event.ctrlKey ||
			event.shiftKey ||
			(!props.href && rowAction()?.target === "_blank")
		) {
			window.open(link, "_blank", "noopener,noreferrer");
		} else {
			navigate(link);
		}
		props.onOpen?.();
	};
	const onClickHandler = (event: MouseEvent) => {
		if (!isRowClick(event) || choice()?.disabled) return;

		const handle = action();
		if (handle) {
			handle();
			return;
		}

		const link = href();
		if (link) openLink(link, event);
		else rowAction()?.onClick?.();
	};
	const onAuxClickHandler = (event: MouseEvent) => {
		const link = href();
		if (event.button !== 1 || !link || !isRowClick(event)) return;

		event.preventDefault();
		openLink(link, event);
	};
	const schedulePreload = () => {
		const link = href();
		if (!link || !adminLinkPath(link)) return;

		clearTimeout(preloadTimeout);
		preloadTimeout = setTimeout(
			() => preloadRoute(link, { preloadData: true }),
			PRELOAD_DELAY_MS,
		);
	};
	const cancelPreload = () => clearTimeout(preloadTimeout);

	// ----------------------------------------
	// Memos
	const isDragging = createMemo(
		() =>
			table.rowReorder.draggingIndex !== null &&
			table.rowReorder.draggingIndex === props.index,
	);
	const isDropTarget = createMemo(() => {
		if (table.rowReorder.draggingIndex === null) return false;
		return (
			table.rowReorder.dropTargetIndex === props.index &&
			table.rowReorder.dropTargetIndex !== table.rowReorder.draggingIndex
		);
	});

	const highlighted = createMemo(
		() =>
			props.current ||
			choice()?.selected ||
			isDropTarget() ||
			(table.isSelectable() && table.isRowSelected(props.index)),
	);

	// ----------------------------------------
	// Effects
	onCleanup(cancelPreload);

	// ----------------------------------------
	// Render
	return (
		<tr
			data-table-row
			data-reorder-index={table.rowReorder.enabled ? props.index : undefined}
			aria-disabled={choice()?.disabled ? "true" : undefined}
			class={classNames(
				"transition-colors",
				{
					"cursor-pointer":
						!choice()?.disabled &&
						(rowAction() !== undefined || action() || href()),
					"opacity-50": choice()?.disabled,
					"outline outline-primary-low-border -outline-offset-1 [&>td]:after:border-primary-low-border":
						props.current,
					"bg-primary-low": highlighted(),
					"hover:bg-row-hover": !highlighted() && !choice()?.disabled,
					"bg-background":
						!highlighted() &&
						(table.variant() === "primary" || !table.variant()),
					"bg-card":
						!highlighted() &&
						(table.variant() === "secondary" ||
							table.variant() === "contained"),
					"opacity-60": isDragging(),
					"outline outline-primary -outline-offset-1 [&>td]:after:border-primary [&>td]:after:border-b-2":
						isDropTarget(),
				},
				props.class,
			)}
			style={{
				"view-transition-name": props.viewTransitionName,
			}}
			onClick={onClickHandler}
			onAuxClick={onAuxClickHandler}
			onPointerEnter={schedulePreload}
			onPointerLeave={cancelPreload}
		>
			<Show when={table.rowReorder.enabled}>
				<TableDragHandleCell
					index={props.index}
					count={table.rowReorder.count}
					onMove={(index) => table.rowReorder.move(props.index, index)}
					onPointerDown={(e) => table.rowReorder.onPointerDown(props.index, e)}
				/>
			</Show>
			<Show when={table.isSelectable() || choice()}>
				<TableSelectionCell
					column={choice() ? "select" : undefined}
					disabled={choice()?.disabled}
					type="td"
					index={props.index}
					value={choice()?.selected ?? table.isRowSelected(props.index)}
					onChange={
						choice()?.onChange ?? (() => table.toggleRowSelected(props.index))
					}
				/>
			</Show>
			{props.children}
			<TableActionMenuCell index={props.index} actions={props.actions || []} />
		</tr>
	);
};

export default TableRow;
