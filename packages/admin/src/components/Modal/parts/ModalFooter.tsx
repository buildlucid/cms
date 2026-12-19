import type { Component } from "solid-js";
import DialogFooter, {
	type DialogFooterProps,
} from "@/components/DialogFooter/DialogFooter";

export type ModalFooterProps = DialogFooterProps;

/** Sticky messages and actions at the bottom of the modal. */
export const ModalFooter: Component<ModalFooterProps> = (props) => {
	// ----------------------------------------
	// Render
	return <DialogFooter {...props} type="modal" />;
};
