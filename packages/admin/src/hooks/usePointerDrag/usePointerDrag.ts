import { onCleanup } from "solid-js";
import { createDragScroll, type DragPoint } from "./drag-scroll";

export type { DragPoint };

interface Gesture {
	move: (point: DragPoint) => void;
	end: (commit: boolean) => void;
}

const DRAG_DISTANCE = 6;
const TOUCH_HOLD_MS = 300;
const TOUCH_TOLERANCE = 8;

const edgeScroll = (surface: HTMLElement, gesture: Gesture): Gesture => {
	const scroll = createDragScroll(surface, gesture.move);
	return {
		move(point) {
			gesture.move(point);
			scroll.move(point);
		},
		end(commit) {
			scroll.stop();
			gesture.end(commit);
		},
	};
};

/** Keep taps and swipes native until a drag starts. Dedicated touch handles can move immediately. */
export const usePointerDrag = () => {
	let cancel: (() => void) | undefined;
	onCleanup(() => cancel?.());

	return (
		event: PointerEvent,
		surface: HTMLElement,
		start: (origin: DragPoint) => Gesture,
		touchMode: "hold" | "direct" = "hold",
	) => {
		if (cancel || event.button !== 0 || !event.isPrimary) return;

		const { pointerId } = event;
		const origin = { x: event.clientX, y: event.clientY };
		const listeners = new AbortController();
		const { signal } = listeners;
		let hold: ReturnType<typeof setTimeout> | undefined;
		let gesture: Gesture | undefined;

		const finish = (commit: boolean) => {
			clearTimeout(hold);
			listeners.abort();
			cancel = undefined;
			gesture?.end(commit);
		};
		cancel = () => finish(false);

		const begin = () => {
			if (!surface.isConnected) return finish(false);
			// oxlint-disable-next-line lucid/comments -- capture stops release clicks reaching list buttons
			// Capture on the list so a drag cannot click a button on release.
			// The browser releases capture on pointerup, including after Escape.
			surface.setPointerCapture(pointerId);
			gesture = edgeScroll(surface, start(origin));
		};
		const move = (next: PointerEvent) => {
			if (next.pointerId !== pointerId) return;
			const point = { x: next.clientX, y: next.clientY };
			if (!gesture) {
				const distance = Math.hypot(point.x - origin.x, point.y - origin.y);
				if (hold !== undefined) {
					if (distance > TOUCH_TOLERANCE) finish(false);
					return;
				}
				if (distance < DRAG_DISTANCE) return;
				begin();
			}
			gesture?.move(point);
		};

		if (event.pointerType === "touch" && touchMode === "hold") {
			hold = setTimeout(begin, TOUCH_HOLD_MS);
			// oxlint-disable-next-line lucid/comments -- touch that stops momentum scrolling belongs to browser
			// A touch that stops momentum scrolling still belongs to the browser.
			window.addEventListener(
				"touchstart",
				(touch) => {
					if (!touch.cancelable || touch.touches.length > 1) finish(false);
				},
				{ signal, passive: true },
			);
			window.addEventListener(
				"touchmove",
				(touch) => {
					if (gesture && touch.cancelable) touch.preventDefault();
				},
				{ signal, passive: false },
			);
			window.addEventListener("contextmenu", (menu) => menu.preventDefault(), {
				signal,
			});
		}
		window.addEventListener("pointermove", move, { signal });
		window.addEventListener(
			"pointerup",
			(up) => {
				if (up.pointerId !== pointerId) return;
				if (gesture) move(up);
				finish(true);
			},
			{ signal },
		);
		window.addEventListener(
			"pointercancel",
			(next) => {
				if (next.pointerId === pointerId) finish(false);
			},
			{ signal },
		);
		window.addEventListener("blur", cancel, { signal });
		window.addEventListener(
			"keydown",
			(key) => {
				if (key.key !== "Escape") return;
				if (gesture) {
					key.preventDefault();
					key.stopPropagation();
				}
				finish(false);
			},
			{ signal, capture: true },
		);
	};
};
