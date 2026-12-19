export type DragPoint = { x: number; y: number };

const EDGE = 56;
const MAX_SPEED = 0.85; // pixels per millisecond

/** Stop at a dialog boundary even when the dialog itself has nothing to scroll. */
const scrollParent = (source: HTMLElement) => {
	for (
		let parent: HTMLElement | null = source;
		parent;
		parent = parent.parentElement
	) {
		if (parent.matches("[data-drawer-content], [data-modal-content]")) {
			return parent;
		}
		if (
			parent.scrollHeight > parent.clientHeight &&
			["auto", "scroll"].includes(getComputedStyle(parent).overflowY)
		) {
			return parent;
		}
	}
	return document.scrollingElement ?? document.documentElement;
};

/** Keep following the pointer as the list scrolls, including while it is held still. */
export const createDragScroll = (
	source: HTMLElement,
	onScroll: (point: DragPoint) => void,
) => {
	const scroller = scrollParent(source);
	const page = scroller === document.scrollingElement;
	const header = page
		? document.querySelector("[data-drag-scroll-header]")
		: null;
	const footer = page
		? null
		: scroller.querySelector("[data-drawer-footer], [data-modal-footer]");
	const navigation = page
		? Number.parseFloat(
				getComputedStyle(source.closest("main") ?? source).paddingBottom,
			)
		: 0;
	let previous = 0;
	let frame = 0;
	let pointer: DragPoint;

	const tick = (now: number) => {
		frame = 0;
		if (!source.isConnected) return;
		const bounds = page ? undefined : scroller.getBoundingClientRect();
		const top = Math.max(
			0,
			header?.getBoundingClientRect().bottom ?? bounds?.top ?? 0,
		);
		const bottom = Math.min(
			window.innerHeight - navigation,
			footer?.getBoundingClientRect().top ??
				bounds?.bottom ??
				window.innerHeight,
		);
		const edge = Math.min(EDGE, (bottom - top) / 4);
		if (edge <= 0) return;
		const delta =
			pointer.y < top + edge
				? pointer.y - top - edge
				: Math.max(0, pointer.y - bottom + edge);
		if (!delta) return;

		const start = scroller.scrollTop;
		const speed = Math.max(-1, Math.min(1, delta / edge));
		scroller.scrollTop +=
			speed * Math.min(32, Math.max(1, now - previous)) * MAX_SPEED;
		if (scroller.scrollTop === start) return;
		previous = now;
		onScroll(pointer);
		frame = requestAnimationFrame(tick);
	};

	return {
		move(point: DragPoint) {
			pointer = point;
			if (frame) return;
			previous = performance.now() - 8;
			frame = requestAnimationFrame(tick);
		},
		stop() {
			cancelAnimationFrame(frame);
			frame = 0;
		},
	};
};
