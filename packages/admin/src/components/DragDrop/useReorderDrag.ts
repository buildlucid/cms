import { usePointerDrag } from "@/hooks/usePointerDrag/usePointerDrag";

interface ReorderList {
	root: HTMLElement;
	selector: string;
	onStart: () => void;
	onTarget: (item: HTMLElement | null) => void;
	onEnd: (dropped: boolean) => void;
}

/** Track the row beneath the pointer while scrolling. A drop outside this list cancels the move. */
export const useReorderDrag = () => {
	const press = usePointerDrag();

	return (event: PointerEvent, list: ReorderList) => {
		if (!(event.target instanceof Element)) return;
		const grip = event.target.closest("[data-reorder-handle]");
		//* On a widget the whole card can move, except for its other buttons.
		if (!grip && event.target.closest("button, a, input, select, textarea")) {
			return;
		}

		press(
			event,
			list.root,
			() => {
				list.onStart();
				let target: HTMLElement | null | undefined;
				return {
					move: ({ x, y }) => {
						const match = document
							.elementFromPoint(x, y)
							?.closest<HTMLElement>(list.selector);
						const next = match && list.root.contains(match) ? match : null;
						if (next === target) return;
						target = next;
						list.onTarget(target);
					},
					end: (commit) => list.onEnd(commit && !!target),
				};
			},
			grip ? "direct" : "hold",
		);
	};
};
