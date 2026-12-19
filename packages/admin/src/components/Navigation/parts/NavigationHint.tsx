import type { JSX } from "@solidjs/web";
import { type Component, Show } from "solid-js";
import Tooltip from "@/components/Tooltip/Tooltip";
import { getDirection } from "@/translations";

/** Labels icon-only controls on the side facing the page. */
export const NavigationHint: Component<{
	label?: string;
	children: JSX.Element;
}> = (props) => {
	// ----------------------------------------
	// Render
	return (
		<Show when={props.label} fallback={props.children}>
			<Tooltip
				as="span"
				class="block"
				content={props.label}
				placement={getDirection() === "rtl" ? "left" : "right"}
			>
				{props.children}
			</Tooltip>
		</Show>
	);
};
