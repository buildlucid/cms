import type { JSX } from "@solidjs/web";
import classNames from "classnames";
import type { Component } from "solid-js";

export interface ModalActionsProps {
	class?: string;
	children: JSX.Element;
}

/** Groups the footer's buttons, aligned to the end. */
export const ModalActions: Component<ModalActionsProps> = (props) => {
	// ----------------------------------------
	// Render
	return (
		<div data-modal-actions class={classNames("dialog-actions", props.class)}>
			{props.children}
		</div>
	);
};
