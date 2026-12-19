import { TbOutlineAlertTriangle } from "solid-icons/tb";
import type { Component } from "solid-js";

/** Align the icon with the first line, including when the message wraps. */
export const ErrorText: Component<{ message: string }> = (props) => {
	// ----------------------------------------
	// Render
	return (
		<span class="flex min-w-0 items-start gap-1.5 text-sm text-danger-low-foreground">
			<span aria-hidden="true" class="flex h-[1lh] shrink-0 items-center">
				<TbOutlineAlertTriangle size={14} />
			</span>
			<span class="wrap-anywhere">{props.message}</span>
		</span>
	);
};
