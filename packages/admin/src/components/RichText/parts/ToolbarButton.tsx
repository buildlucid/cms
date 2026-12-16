import type { JSX } from "@solidjs/web";
import type { Component } from "solid-js";
import Tooltip from "@/components/Tooltip/Tooltip";

const ToolbarButton: Component<{
	/** Formatting toggles expose the selection state. Dialog triggers only highlight it. */
	pressed?: boolean;
	active?: boolean;
	onClick: () => void;
	disabled?: boolean;
	title: string;
	children: JSX.Element;
}> = (props) => {
	// ----------------------------------------
	// Render
	return (
		<Tooltip
			type="button"
			aria-pressed={
				props.pressed === undefined
					? undefined
					: props.pressed
						? "true"
						: "false"
			}
			class="rich-text-control w-7 justify-center pointer-coarse:w-9"
			data-active={props.active ? "" : undefined}
			aria-label={props.title}
			onMouseDown={(e) => e.preventDefault()}
			onClick={props.onClick}
			disabled={props.disabled}
			content={props.title}
		>
			{props.children}
		</Tooltip>
	);
};

export default ToolbarButton;
