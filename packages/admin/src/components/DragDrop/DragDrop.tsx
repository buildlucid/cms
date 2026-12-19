import type { JSX } from "@solidjs/web";
import {
	type Accessor,
	type Component,
	createMemo,
	createSignal,
	flush,
} from "solid-js";
import { prefersReducedMotion } from "@/utils/motion";
import type { ReorderHandleProps } from "./ReorderHandle";
import { useReorderDrag } from "./useReorderDrag";

interface DragItemProps {
	ref: string;
	key: string;
}

export interface DragDropControls {
	getReorderProps: (ref: string, key?: string) => ReorderHandleProps;
	getDragging: Accessor<DragItemProps | undefined>;
	getDraggingTarget: Accessor<DragItemProps | undefined>;

	onPointerDown: (event: PointerEvent, item: DragItemProps) => void;
}

interface DragDropProps {
	/** Keys in their current display order. */
	order: readonly string[];
	sortOrder: (_ref: string, _targetRef: string) => void;
	/** Runs as a drag starts, moves over another item and ends: the dragged item's ref and the one it's over, then undefined. */
	onDragChange?: (drag: { ref: string; over: string } | undefined) => void;
	animationMode?: "auto" | "view-transition" | "web-animation";
	children: (_props: { dragDrop: DragDropControls }) => JSX.Element;
}

const DragDrop: Component<DragDropProps> = (props) => {
	// ------------------------------
	// State & Hooks
	let containerRef: HTMLDivElement | undefined;
	const reorder = useReorderDrag();

	const [getDragging, setDragging] = createSignal<DragItemProps | undefined>(
		undefined,
	);

	const [getDraggingTarget, setDraggingTarget] = createSignal<
		DragItemProps | undefined
	>(undefined);
	// ------------------------------
	// Memos
	const positions = createMemo(
		() => new Map(props.order.map((ref, index) => [ref, index])),
	);

	// ----------------------------------------
	// Functions
	const getReorderProps = (ref: string, key?: string): ReorderHandleProps => ({
		onPointerDown: key
			? (event) => onPointerDown(event, { ref, key })
			: undefined,
		index: positions().get(ref) ?? -1,
		count: props.order.length,
		onMove: (index) => {
			const target = props.order[index];
			if (target === undefined || target === ref) return;
			props.sortOrder(ref, target);
			// oxlint-disable-next-line lucid/comments -- a move can remount the item, losing the grip element
			// A move can remount the item, so find the grip by its stable key.
			queueMicrotask(() => {
				containerRef
					?.querySelector<HTMLElement>(
						`[data-dragref="${getDragKeySelector(ref)}"] [data-reorder-handle]`,
					)
					?.focus();
			});
		},
	});

	const getDragKeySelector = (dragKey: string) => {
		if ("CSS" in window && typeof window.CSS.escape === "function") {
			return window.CSS.escape(dragKey);
		}

		return dragKey.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
	};

	const itemSelector = (key: string) =>
		`[data-dragkey="${getDragKeySelector(key)}"][data-dragref]`;

	const getDragElements = (dragKey: string) => {
		if (!containerRef) return [];

		return Array.from(
			containerRef.querySelectorAll<HTMLElement>(itemSelector(dragKey)),
		);
	};

	const captureElementPositions = (dragKey: string) => {
		const positions = new Map<string, DOMRect>();

		for (const element of getDragElements(dragKey)) {
			const dragRef = element.dataset.dragref;
			if (!dragRef) continue;

			positions.set(dragRef, element.getBoundingClientRect());
		}

		return positions;
	};

	const animateWithWebAnimations = (
		dragKey: string,
		updateFn: VoidFunction,
	) => {
		const beforePositions = captureElementPositions(dragKey);
		updateFn();

		requestAnimationFrame(() => {
			for (const element of getDragElements(dragKey)) {
				const dragRef = element.dataset.dragref;
				if (!dragRef) continue;

				const before = beforePositions.get(dragRef);
				if (!before) continue;

				const after = element.getBoundingClientRect();
				const deltaX = before.left - after.left;
				const deltaY = before.top - after.top;

				if (deltaX === 0 && deltaY === 0) continue;

				element.animate(
					[
						{
							transform: `translate(${deltaX}px, ${deltaY}px)`,
						},
						{
							transform: "translate(0, 0)",
						},
					],
					{
						duration: 160,
						easing: "ease",
					},
				);
			}
		});
	};

	const shouldUseViewTransition = () =>
		props.animationMode !== "web-animation" &&
		"startViewTransition" in document;

	const updateSortOrder = () => {
		const dragging = getDragging();
		const dragTarget = getDraggingTarget();
		if (dragging === undefined || dragTarget === undefined) return;
		if (dragging.ref === dragTarget.ref) return;

		// oxlint-disable-next-line lucid/comments -- DOM order must flush before the transition captures it
		// Flush the new DOM order before capturing the transition.
		const updateFn = () => {
			props.sortOrder(dragging.ref, dragTarget.ref);
			flush();
		};

		if (prefersReducedMotion()) {
			updateFn();
		} else if (shouldUseViewTransition()) {
			document.startViewTransition(updateFn);
		} else if (props.animationMode === "web-animation") {
			animateWithWebAnimations(dragging.key, updateFn);
		} else {
			updateFn();
		}
	};

	// ------------------------------
	// Events
	const onPointerDown = (event: PointerEvent, item: DragItemProps) => {
		if (!containerRef) return;
		reorder(event, {
			root: containerRef,
			onStart: () => {
				setDragging(item);
				setDraggingTarget(item);
				props.onDragChange?.({ ref: item.ref, over: item.ref });
			},
			selector: itemSelector(item.key),
			onEnd: onDragEnd,
			onTarget: (element) => {
				const ref = element?.dataset.dragref;
				setDraggingTarget(ref ? { key: item.key, ref } : undefined);
				props.onDragChange?.({ ref: item.ref, over: ref ?? item.ref });
			},
		});
	};

	const onDragEnd = (dropped: boolean) => {
		if (dropped) updateSortOrder();
		setDragging(undefined);
		setDraggingTarget(undefined);
		props.onDragChange?.(undefined);
	};

	// ----------------------------------
	// Render
	return (
		<div
			ref={containerRef}
			class="w-full [overflow-anchor:none] data-reordering:cursor-grabbing data-reordering:select-none"
			data-reordering={getDragging() ? "" : undefined}
		>
			{props.children({
				dragDrop: {
					getReorderProps,
					getDragging,
					getDraggingTarget,
					onPointerDown,
				},
			})}
		</div>
	);
};

export default DragDrop;
