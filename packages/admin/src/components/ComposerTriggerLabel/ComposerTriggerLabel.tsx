import { dynamic, type JSX } from "@solidjs/web";
import classnames from "classnames";
import { TbOutlineChevronDown, TbOutlineChevronRight } from "solid-icons/tb";
import type { Component } from "solid-js";

/** Keeps the icon and chevron visible even for long labels. */
const ComposerTriggerLabel: Component<{
	icon: JSX.Element;
	label: string;
	/** Keep only the icon when the composer is narrow. The trigger must have an accessible name. */
	collapse?: boolean;
	/** `right` for triggers that open somewhere else rather than a menu. @default "down" */
	chevron?: "down" | "right";
}> = (props) => {
	// ----------------------------------------
	// Memos
	const Chevron = dynamic(() =>
		props.chevron === "right" ? TbOutlineChevronRight : TbOutlineChevronDown,
	);

	// ----------------------------------------
	// Render
	return (
		<>
			{props.icon}
			<span
				class={classnames(
					"ml-0.5 truncate",
					props.collapse && "@max-lg/composer:hidden",
				)}
			>
				{props.label}
			</span>
			<Chevron
				size={10}
				class={classnames(
					"shrink-0",
					props.collapse && "@max-lg/composer:hidden",
				)}
			/>
		</>
	);
};

export default ComposerTriggerLabel;
