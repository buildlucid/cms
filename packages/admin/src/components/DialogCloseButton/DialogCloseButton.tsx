import { Dialog } from "@kobalte/core/dialog";
import classNames from "classnames";
import { TbOutlineX } from "solid-icons/tb";
import type { Component } from "solid-js";
import { getButtonClasses } from "@/components/Button/classes";
import T from "@/translations";

export interface DialogCloseButtonProps {
	class?: string;
}

/** Closes the active dialog. Both modal and drawer headers include this button. */
const DialogCloseButton: Component<DialogCloseButtonProps> = (props) => {
	// ------------------------------
	// Render
	return (
		<Dialog.CloseButton
			data-dialog-close-button
			aria-label={T()("common.close")}
			class={classNames(
				getButtonClasses({ variant: "ghost", size: "xs", shape: "square" }),
				"-my-0.5 -me-0.5 shrink-0 after:absolute after:-inset-1.5 pointer-coarse:-my-1 pointer-coarse:-me-1",
				props.class,
			)}
		>
			<TbOutlineX size={16} />
		</Dialog.CloseButton>
	);
};

export default DialogCloseButton;
