import classnames from "classnames";
import { TbOutlineX } from "solid-icons/tb";
import type { Component } from "solid-js";
import Tooltip from "@/components/Tooltip/Tooltip";

/** Removes an unsent attachment from a draft. */
const AgentReferenceRemoveButton: Component<{
	label: string;
	class: string;
	onRemove: () => void;
}> = (props) => {
	// ----------------------------------------
	// Render
	return (
		<Tooltip
			type="button"
			class={classnames(
				"absolute flex size-6 items-center justify-center rounded-md border border-border bg-input text-icon opacity-0 transition-[opacity,background-color,color,border-color] hover:border-danger-low-border hover:bg-danger-low hover:text-danger-low-foreground focus-ring focus-visible:opacity-100 group-hover:opacity-100 pointer-coarse:size-7 pointer-coarse:opacity-100",
				props.class,
			)}
			aria-label={props.label}
			content={props.label}
			onClick={props.onRemove}
		>
			<TbOutlineX size={12} aria-hidden="true" />
		</Tooltip>
	);
};

export default AgentReferenceRemoveButton;
