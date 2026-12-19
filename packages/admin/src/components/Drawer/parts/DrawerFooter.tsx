import { type Component, useContext } from "solid-js";
import DialogFooter, {
	type DialogFooterProps,
} from "@/components/DialogFooter/DialogFooter";
import { DrawerContext } from "../DrawerContext";

export type DrawerFooterProps = DialogFooterProps;

/** Sticky messages and actions at the bottom of the drawer. */
export const DrawerFooter: Component<DrawerFooterProps> = (props) => {
	const { padding } = useContext(DrawerContext);
	// ----------------------------------------
	// Render
	return <DialogFooter {...props} type="drawer" padding={padding()} />;
};
