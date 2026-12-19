import { createHotkey } from "@tanstack/solid-hotkeys";
import {
	type Component,
	createEffect,
	createMemo,
	onCleanup,
	Show,
} from "solid-js";
import HoverRevealBar from "@/components/HoverRevealBar/HoverRevealBar";
import { useAgentSession } from "@/hooks/useAgentSession/useAgentSession";
import { useHoverReveal } from "@/hooks/useHoverReveal/useHoverReveal";
import { useMediaQuery } from "@/hooks/useMediaQuery/useMediaQuery";
import { usePointerNear } from "@/hooks/usePointerNear/usePointerNear";
import lazyPage from "@/utils/lazy-page";
import { shortcuts } from "@/utils/shortcuts";

const AgentPanelContent = lazyPage(() => import("./parts/AgentPanelContent"));

const FLOATING_SELECTOR =
	"[data-popper-positioner], [data-kb-top-layer], [role='menu'], [role='listbox'], [role='dialog']";

/**
 * Persistent agent chat beside admin pages. Docks from xl and overlays smaller screens. Remembers
 * its open state; when closed, edge hover reveals it with an option to pin it open.
 */
const AgentPanel: Component = () => {
	// ----------------------------------------
	// State & Hooks
	const session = useAgentSession();
	const desktop = useMediaQuery("(width >= 48rem)");
	let peekRef: HTMLElement | undefined;
	let edgeRef: HTMLDivElement | undefined;
	const canPeek = createMemo(
		() => desktop() && session.panel.available() && !session.panel.open(),
	);
	const peek = useHoverReveal({ element: () => peekRef, enabled: canPeek });
	const nearEdge = usePointerNear({
		element: () => edgeRef,
		enabled: canPeek,
	});
	const peeked = createMemo<boolean>((was = false) => was || peek.revealed());

	// ----------------------------------------
	// Effects
	createHotkey(
		shortcuts.toggleAgentPanel.hotkey,
		() => session.panel.setOpen(!session.panel.open()),
		() => ({
			enabled: session.panel.available(),
		}),
	);
	createEffect(session.panel.visible, (visible) => {
		document.documentElement.toggleAttribute("data-agent-panel", visible);
	});
	createEffect(peek.revealed, (revealed) => {
		if (!revealed) return;
		const onPointerDown = (event: PointerEvent) => {
			const target = event.target;
			if (
				!(target instanceof Element) ||
				peekRef?.contains(target) ||
				edgeRef?.contains(target) ||
				target.closest(FLOATING_SELECTOR)
			) {
				return;
			}
			peek.conceal();
		};
		const onKeyDown = (event: KeyboardEvent) => {
			if (
				event.key !== "Escape" ||
				event.defaultPrevented ||
				(event.target instanceof Element &&
					event.target.closest(FLOATING_SELECTOR))
			) {
				return;
			}
			peek.conceal();
		};
		document.addEventListener("pointerdown", onPointerDown, true);
		window.addEventListener("keydown", onKeyDown);
		return () => {
			document.removeEventListener("pointerdown", onPointerDown, true);
			window.removeEventListener("keydown", onKeyDown);
		};
	});
	onCleanup(() => document.documentElement.removeAttribute("data-agent-panel"));

	// ----------------------------------------
	// Render
	return (
		<>
			<Show when={session.panel.visible() || (canPeek() && peeked())}>
				<AgentPanelContent
					peek={
						canPeek()
							? {
									revealed: peek.revealed(),
									ref: (element) => {
										peekRef = element;
									},
									handlers: peek.handlers,
									onConceal: peek.conceal,
									onPin: () => session.panel.setOpen(true),
								}
							: undefined
					}
				/>
			</Show>
			<Show when={canPeek()}>
				<div
					ref={edgeRef}
					aria-hidden="true"
					class="group fixed inset-y-0 inset-e-0 z-38 w-4"
					onPointerEnter={peek.handlers.onPointerEnter}
					onPointerLeave={peek.handlers.onPointerLeave}
				>
					<HoverRevealBar
						orientation="vertical"
						hidden={peek.revealed() || !nearEdge()}
						class="top-1/2 inset-e-1 -translate-y-1/2"
					/>
				</div>
			</Show>
		</>
	);
};

export default AgentPanel;
