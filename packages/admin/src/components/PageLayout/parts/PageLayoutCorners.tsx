import classNames from "classnames";
import type { Component } from "solid-js";

/** Keeps the rounded frame visible as the content scrolls beneath it. */
export const PageLayoutCorners: Component<{
	position: "top" | "bottom";
}> = (props) => {
	// ----------------------------------------
	// Memos
	const top = () => props.position === "top";

	// ----------------------------------------
	// Render
	return (
		<>
			<span
				aria-hidden="true"
				class={classNames(
					"fixed inset-e-agent-panel inset-s-0 z-35 h-2 bg-sidebar md:inset-s-navigation md:h-4",
					!top() && "max-md:hidden",
					top() ? "top-0" : "bottom-0",
				)}
			/>
			<div
				aria-hidden="true"
				class={classNames(
					"sticky z-35 border-line",
					top()
						? "top-2 border-t md:top-4"
						: "bottom-mobile-nav border-b md:bottom-4",
				)}
			>
				{top() ? (
					<>
						<span class="inverted-corner-top-left absolute top-0 left-0 bg-line size-3" />
						<span class="inverted-corner-top-left absolute -top-px -left-px bg-sidebar size-3" />
						<span class="inverted-corner-top-right absolute top-0 right-0 bg-line size-3" />
						<span class="inverted-corner-top-right absolute -top-px -right-px bg-sidebar size-3" />
					</>
				) : (
					<>
						<span class="inverted-corner-bottom-left absolute bottom-0 left-0 bg-line size-3" />
						<span class="inverted-corner-bottom-left absolute -bottom-px -left-px bg-sidebar size-3" />
						<span class="inverted-corner-bottom-right absolute right-0 bottom-0 bg-line size-3" />
						<span class="inverted-corner-bottom-right absolute -right-px -bottom-px bg-sidebar size-3" />
					</>
				)}
			</div>
		</>
	);
};
