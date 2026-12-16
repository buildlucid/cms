import { onCleanup } from "solid-js";

/**
 * Keep an open flyout while the pointer travels towards either end of its near edge.
 * Deliberate vertical movement, a reversal, or pausing on a sibling changes rows.
 */
export const createMenuAim = () => {
	let origin: { row: HTMLElement; x: number; y: number } | undefined;
	let lastX = 0;
	let timer: ReturnType<typeof setTimeout> | undefined;

	const reset = () => {
		clearTimeout(timer);
		timer = undefined;
		origin = undefined;
	};
	onCleanup(reset);

	const headingToPanel = ({ clientX: x, clientY: y }: PointerEvent) => {
		const id = origin?.row.getAttribute("aria-controls");
		const panel = id && document.getElementById(id);
		if (!origin || !panel) return false;

		const { left, right, top, bottom } = panel.getBoundingClientRect();
		if (origin.x >= left && origin.x <= right) return false;
		const edge = origin.x < left ? left : right;
		const distance = edge - origin.x;
		if ((x - lastX) * distance < 0) return false;
		const progress = (x - origin.x) / distance;
		if (progress <= 0 || progress >= 1) return false;
		const offset = y - origin.y;
		return (
			offset >= (top - origin.y) * progress - 4 &&
			offset <= (bottom - origin.y) * progress + 4
		);
	};

	const defer = (
		event: PointerEvent,
		row: HTMLElement,
		activate: () => void,
	) => {
		const { clientX: x, clientY: y } = event;
		if (origin && row !== origin.row && headingToPanel(event)) {
			lastX = x;
			clearTimeout(timer);
			timer = setTimeout(() => {
				reset();
				if (row.matches(":hover")) activate();
			}, 140);
			return true;
		}

		reset();
		origin = { row, x, y };
		lastX = x;
		return false;
	};

	return { defer, reset, headingToPanel };
};
