import type { JSX } from "@solidjs/web";
import classnames from "classnames";
import { TbOutlineX } from "solid-icons/tb";
import {
	createEffect,
	createUniqueId,
	type ParentComponent,
	Show,
} from "solid-js";
import Button from "@/components/Button/Button";
import T from "@/translations";
import { preferredScrollBehavior } from "@/utils/motion";

/** A closable sidebar card for chat details. */
const AgentSidebarCard: ParentComponent<{
	title: JSX.Element;
	/** A label above the title. */
	label?: string;
	onClose: () => void;
	/** Scrolls the card into view when it opens and whenever this changes, such as when another call is selected. */
	reveal?: string;
	class?: string;
}> = (props) => {
	// ----------------------------------------
	// State & Hooks
	const id = createUniqueId();
	let card: HTMLElement | undefined;

	// ----------------------------------------
	// Functions
	//* Wait for the slide-in so scrolling stays within the sidebar.
	const revealCard = async () => {
		await new Promise(requestAnimationFrame);
		if (!card) return;

		await Promise.allSettled(
			card.getAnimations().map((animation) => animation.finished),
		);

		card.scrollIntoView({
			block: "nearest",
			behavior: preferredScrollBehavior(),
		});
	};

	// ----------------------------------------
	// Effects
	//* The details card can push this out of view.
	createEffect(
		() => props.reveal,
		(reveal) => {
			if (reveal !== undefined) void revealCard();
		},
	);

	// ----------------------------------------
	// Render
	return (
		<aside
			ref={card}
			aria-labelledby={id}
			class={classnames(
				"flex scroll-my-4 shrink-0 flex-col gap-4 rounded-xl border border-border bg-card p-4 animate-slide-from-right-in in-data-agent-details:animate-none md:p-5",
				props.class,
			)}
		>
			<div class="flex items-start justify-between gap-2">
				<div class="min-w-0">
					<Show when={props.label}>
						<p class="mb-1 text-xs text-muted">{props.label}</p>
					</Show>
					<h2 id={id} class="wrap-anywhere text-sm font-medium text-title">
						{props.title}
					</h2>
				</div>
				<Button
					data-dialog-close-button=""
					size="xs"
					variant="ghost"
					shape="square"
					class="-mt-1 -me-1"
					aria-label={T()("common.close")}
					onClick={() => props.onClose()}
				>
					<TbOutlineX size={16} aria-hidden="true" />
				</Button>
			</div>
			{props.children}
		</aside>
	);
};

export default AgentSidebarCard;
