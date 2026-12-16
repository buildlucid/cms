import classNames from "classnames";
import { TbOutlineChevronLeft, TbOutlineChevronRight } from "solid-icons/tb";
import { type Component, Show } from "solid-js";
import T from "@/translations";
import type { TabsSize, TabsVariant } from "../tabsClasses";

/**
 * Scrolls overflowing tabs. The edges fade into the track or `--tabs-surface`.
 * Arrow navigation keeps the scroll button out of the tab order.
 */
export const TabsScrollButton: Component<{
	edge: "start" | "end";
	variant: TabsVariant;
	size: TabsSize;
	onClick: () => void;
}> = (props) => {
	// ----------------------------------------
	// Render
	return (
		<div
			class={classNames(
				"pointer-events-none absolute z-20 flex w-12 items-center from-[66%] to-transparent",
				props.edge === "start"
					? "justify-start bg-linear-to-r rtl:bg-linear-to-l"
					: "justify-end bg-linear-to-l rtl:bg-linear-to-r",
				props.variant === "segmented"
					? [
							"from-soft",
							props.size === "md" ? "inset-y-0.75" : "inset-y-0.5",
							props.edge === "start"
								? [
										"rounded-s-sm",
										props.size === "md" ? "inset-s-0.75" : "inset-s-0.5",
									]
								: [
										"rounded-e-sm",
										props.size === "md" ? "inset-e-0.75" : "inset-e-0.5",
									],
						]
					: [
							//* Cover the edges of the scroller, including the extra space around each focus ring.
							"inset-y-0 from-[var(--tabs-surface,var(--color-background))] [--edge:calc(var(--tabs-inset,0px)_-_0.375rem)]",
							props.edge === "start" ? "inset-s-(--edge)" : "inset-e-(--edge)",
						],
			)}
		>
			<button
				type="button"
				tabindex={-1}
				aria-label={
					props.edge === "start"
						? T()("tabs.scroll.start")
						: T()("tabs.scroll.end")
				}
				class="pointer-events-auto flex size-6 items-center justify-center rounded-sm text-icon pointer-coarse:size-7 transition-colors focus-ring-inset hover:bg-card-hover hover:text-title"
				onClick={() => props.onClick()}
			>
				<Show
					when={props.edge === "start"}
					fallback={<TbOutlineChevronRight size={14} class="rtl:rotate-180" />}
				>
					<TbOutlineChevronLeft size={14} class="rtl:rotate-180" />
				</Show>
			</button>
		</div>
	);
};
