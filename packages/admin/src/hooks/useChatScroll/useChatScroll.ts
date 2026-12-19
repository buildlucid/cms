import { type Accessor, createEffect, createSignal, untrack } from "solid-js";
import { preferredScrollBehavior } from "@/utils/motion";

const endThreshold = 32;
const earlierMargin = "600px";
const settleFrames = 10;
const intentWindow = 600;
const clampWindow = 50;
const messageOffset = 24;
const scrollKeys = new Set([
	"ArrowUp",
	"ArrowDown",
	"PageUp",
	"PageDown",
	"Home",
	"End",
	" ",
]);

export interface UseChatScrollOptions {
	/** Whether older messages can be loaded above. */
	hasEarlier: Accessor<boolean>;
	loadEarlier: () => Promise<unknown>;
}

/**
 * Scrolling for a chat that grows at the bottom and pages in history at the top.
 * It keeps the reader at the end while new output arrives, and loads older messages
 * without moving what is on screen.
 *
 * Attach `setViewport` to the scrolling element, `setContent` to the element
 * inside it that grows, and `setSentinel` to an element at the top of the content.
 * Messages must carry their id in a `data-chat-message` attribute.
 */
export const useChatScroll = (options: UseChatScrollOptions) => {
	// ----------------------------------------
	// State & Hooks
	const [viewport, setViewport] = createSignal<HTMLElement>();
	const [content, setContent] = createSignal<HTMLElement>();
	const [sentinel, setSentinel] = createSignal<HTMLElement>();
	const [following, setFollowing] = createSignal(true);
	const [nearTop, setNearTop] = createSignal(false);
	const [loadingEarlier, setLoadingEarlier] = createSignal(false);
	const [stalled, setStalled] = createSignal(false);
	let lastTop = 0;
	let intentUntil = 0;
	let dragging = false;
	let changedAt = 0;

	// ----------------------------------------
	// Functions
	const distanceFromEnd = (element: HTMLElement) =>
		element.scrollHeight - element.clientHeight - element.scrollTop;
	const firstMessage = () =>
		Array.from(
			content()?.querySelectorAll<HTMLElement>("[data-chat-message]") ?? [],
		).find((message) => message.offsetParent !== null);

	const reading = () => dragging || performance.now() < intentUntil;
	const onIntent = () => {
		intentUntil = performance.now() + intentWindow;
	};
	const scrollToEnd = (behavior: ScrollBehavior = "instant") => {
		setFollowing(true);
		const element = viewport();
		element?.scrollTo({
			top: element.scrollHeight,
			behavior: behavior === "smooth" ? preferredScrollBehavior() : behavior,
		});
	};
	const scrollToMessage = (id: string) => {
		const element = viewport();
		const target = content()?.querySelector<HTMLElement>(
			`[data-chat-message="${CSS.escape(id)}"]`,
		);
		if (!element || !target) return;
		const end = element.scrollHeight - element.clientHeight;
		const top = Math.min(
			end,
			element.scrollTop +
				target.getBoundingClientRect().top -
				element.getBoundingClientRect().top -
				messageOffset,
		);
		if (end - top > endThreshold) {
			setFollowing(false);
			onIntent();
		}
		element.scrollTo({ top, behavior: preferredScrollBehavior() });
	};
	const onKeyDown = (event: KeyboardEvent) => {
		const target = event.target;
		const typing =
			target instanceof HTMLElement &&
			(target.isContentEditable ||
				target.closest("input, textarea, select") !== null);
		if (event.key === "Tab" || (scrollKeys.has(event.key) && !typing)) {
			onIntent();
		}
	};
	const onPointerDown = (event: PointerEvent) => {
		if (event.target === event.currentTarget) dragging = true;
	};
	const onPointerUp = () => {
		dragging = false;
	};
	const onScroll = () => {
		const element = viewport();
		if (!element) return;
		const top = element.scrollTop;
		const distance = distanceFromEnd(element);
		const up = top < lastTop;
		// oxlint-disable-next-line lucid/comments -- browser clamps scrollTop up when a draft clears
		// Clearing a draft can clamp scrollTop upwards even while the reader is at the end.
		if (distance <= 1) {
			setFollowing(true);
		} else if (up && reading()) {
			setFollowing(false);
		} else if (distance <= endThreshold) {
			setFollowing(true);
		} else if (up && performance.now() - changedAt < clampWindow) {
			if (following()) element.scrollTop = element.scrollHeight;
		} else if (up) {
			setFollowing(false);
		}
		lastTop = element.scrollTop;
	};
	const loadEarlier = async () => {
		const element = viewport();
		const anchor = firstMessage();
		const top = anchor?.getBoundingClientRect().top;
		setLoadingEarlier(true);
		try {
			await options.loadEarlier();
		} finally {
			let frames = 0;
			const settle = () => {
				const moved = firstMessage() !== anchor;
				if (!moved && frames++ < settleFrames) {
					requestAnimationFrame(settle);
					return;
				}
				if (moved && element && anchor && top !== undefined && !following()) {
					element.scrollTop += anchor.getBoundingClientRect().top - top;
					lastTop = element.scrollTop;
				}
				setStalled(!moved);
				setLoadingEarlier(false);
			};
			requestAnimationFrame(settle);
		}
	};

	// ----------------------------------------
	// Effects
	createEffect(viewport, (element) => {
		if (!element) return;
		setFollowing(true);
		element.scrollTop = element.scrollHeight;
		lastTop = element.scrollTop;
		const frame = requestAnimationFrame(() => {
			if (following()) element.scrollTop = element.scrollHeight;
		});
		element.addEventListener("scroll", onScroll, { passive: true });
		element.addEventListener("wheel", onIntent, { passive: true });
		element.addEventListener("touchmove", onIntent, { passive: true });
		window.addEventListener("keydown", onKeyDown);
		element.addEventListener("pointerdown", onPointerDown);
		window.addEventListener("pointerup", onPointerUp);
		window.addEventListener("pointercancel", onPointerUp);
		return () => {
			cancelAnimationFrame(frame);
			element.removeEventListener("scroll", onScroll);
			element.removeEventListener("wheel", onIntent);
			element.removeEventListener("touchmove", onIntent);
			window.removeEventListener("keydown", onKeyDown);
			element.removeEventListener("pointerdown", onPointerDown);
			window.removeEventListener("pointerup", onPointerUp);
			window.removeEventListener("pointercancel", onPointerUp);
		};
	});
	createEffect(
		() => ({ element: content(), scroller: viewport() }),
		({ element, scroller }) => {
			if (!element || !scroller) return;
			const observer = new ResizeObserver(() => {
				if (following()) scroller.scrollTop = scroller.scrollHeight;
				else if (distanceFromEnd(scroller) <= endThreshold) setFollowing(true);
			});
			const changes = new MutationObserver(() => {
				changedAt = performance.now();
			});
			observer.observe(element, { box: "border-box" });
			observer.observe(scroller);
			changes.observe(element, {
				childList: true,
				subtree: true,
				characterData: true,
			});
			return () => {
				observer.disconnect();
				changes.disconnect();
			};
		},
	);
	createEffect(
		() => ({ element: sentinel(), root: viewport() }),
		({ element, root }) => {
			if (!element || !root) return;
			const observer = new IntersectionObserver(
				([entry]) => setNearTop(entry?.isIntersecting ?? false),
				{ root, rootMargin: `${earlierMargin} 0px 0px 0px` },
			);
			observer.observe(element);
			return () => {
				observer.disconnect();
				setNearTop(false);
			};
		},
	);
	createEffect(
		() =>
			[nearTop(), options.hasEarlier(), loadingEarlier(), stalled()] as const,
		([near, more, busy, stuck]) => {
			if (!near) setStalled(false);
			else if (more && !busy && !stuck) void untrack(loadEarlier);
		},
	);

	// ----------------------------------------
	// Return
	return {
		viewport,
		setViewport,
		setContent,
		setSentinel,
		/** True while new output keeps the end in view. */
		following,
		loadingEarlier,
		scrollToEnd,
		scrollToMessage,
	};
};

export default useChatScroll;
