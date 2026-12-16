import classNames from "classnames";
import { type Component, Show } from "solid-js";

/** Only the floating badge has to fit inside an icon button. */
export const navigationCount = (count: number, floating = false) =>
	floating && count > 99 ? "99+" : count;

/** Separate the count from the preceding label so voice controls hear the same words as the parent announces. */
export const NavigationCount: Component<{
	count: number;
	unread?: boolean;
	floating?: boolean;
}> = (props) => {
	// ----------------------------------------
	// Render
	return (
		<Show when={props.count > 0}>
			<span
				data-navigation-count={props.floating ? "floating" : "inline"}
				aria-hidden="true"
				class={classNames(
					"shrink-0 text-center font-medium tabular-nums",
					props.floating
						? "absolute top-px end-0.5 min-w-3 rounded-full px-0.5 whitespace-nowrap text-3xs leading-3"
						: "ms-auto min-w-5 rounded-md px-1 text-2xs leading-4.5",
					props.unread || props.floating
						? "bg-primary-low text-primary-low-foreground"
						: "bg-soft text-body",
				)}
			>
				{` ${navigationCount(props.count, props.floating)}`}
			</span>
		</Show>
	);
};
