import type { JSX } from "@solidjs/web";
import classNames from "classnames";
import { type Component, createEffect, Show } from "solid-js";
import type { DragDropControls } from "@/components/DragDrop/DragDrop";
import ReorderHandle from "@/components/DragDrop/ReorderHandle";
import { useBrickStore } from "@/hooks/useBrickStore/useBrickStore";
import T from "@/translations";

export interface ReferenceRowState {
	key: string;
	summaryId: string;
	dragDrop?: DragDropControls;
	invalid: boolean;
	actions: JSX.Element;
}

/** Only the grip starts a drag. Text and preview buttons stay usable across the rest of the row. */
const ReferenceRow: Component<{
	row?: ReferenceRowState;
	children: JSX.Element;
	footer?: JSX.Element;
	class?: string;
}> = (props) => {
	// ----------------------------------------
	// State & Hooks
	const brickStore = useBrickStore();
	const dragDrop = () => props.row?.dragDrop;
	const item = () => ({ key: "reference", ref: props.row?.key ?? "" });
	const dragging = () => dragDrop()?.getDragging()?.ref === item().ref;
	const dropTarget = () => dragDrop()?.getDraggingTarget()?.ref === item().ref;

	// ----------------------------------------
	// Effects
	createEffect(dragging, (active) => {
		if (!active) return;
		brickStore.get.startRelationFieldDrag();
		return () => brickStore.get.endRelationFieldDrag();
	});

	// ----------------------------------------
	// Render
	return (
		<div
			data-dragkey={dragDrop() && item().key}
			data-dragref={dragDrop() && item().ref}
			class={classNames(
				"group/actions min-w-0 rounded-md border bg-input transition-colors",
				{
					"border-border": !props.row?.invalid,
					"hover:border-body/25": props.row && !props.row.invalid,
					"border-danger": props.row?.invalid,
					"opacity-60": dragging(),
					"ring-1 ring-primary": dropTarget() && !dragging(),
				},
				props.class,
			)}
		>
			<div class="flex min-w-0 items-center gap-1.5 p-2">
				<div
					id={props.row?.summaryId}
					class="flex min-w-0 flex-1 items-center gap-1.5"
				>
					{props.children}
				</div>
				<Show when={dragDrop()}>
					{(controls) => (
						<ReorderHandle
							{...controls().getReorderProps(item().ref, item().key)}
						/>
					)}
				</Show>
				{props.row?.actions}
			</div>
			{props.footer}
		</div>
	);
};

/** Show a saved ID even when its preview is unavailable. It can still be removed or moved. */
export const MissingReference: Component<{
	row: ReferenceRowState;
	label: string;
	id: number;
}> = (props) => {
	// ----------------------------------------
	// Render
	return (
		<ReferenceRow row={props.row}>
			<div class="min-w-0 flex-1 px-1">
				<p class="truncate text-sm font-medium text-subtitle">
					{props.label} #{props.id}
				</p>
				<p class="text-xs text-muted">{T()("fields.select.preview.missing")}</p>
			</div>
		</ReferenceRow>
	);
};

export default ReferenceRow;
