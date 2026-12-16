import type { JSX } from "@solidjs/web";
import classNames from "classnames";
import { type Component, useContext } from "solid-js";
import DialogCloseButton from "@/components/DialogCloseButton/DialogCloseButton";
import { DrawerContext } from "../DrawerContext";

export interface DrawerHeaderProps {
	/** Turn off when tabs sit directly below, as they draw their own border. @default true */
	border?: boolean;
	class?: string;
	children: JSX.Element;
}

/**
 * The top of the drawer, for the title and description. Includes a close
 * button.
 */
export const DrawerHeader: Component<DrawerHeaderProps> = (props) => {
	// ------------------------------
	// State & Hooks
	const { padding } = useContext(DrawerContext);

	// ------------------------------
	// Render
	return (
		<div
			data-drawer-header
			class={classNames(
				"relative",
				{
					"mb-4 border-b border-line": props.border ?? true,
					"mx-4 py-4": padding() === "sm",
					"mx-4 md:mx-6 py-4 md:py-5": padding() === "md",
				},
				props.class,
			)}
		>
			{props.children}
			{/* Positioned on a wrapper: the button is relative for its own tap target. */}
			<div
				class={classNames("absolute inset-e-0", {
					"top-4": padding() === "sm",
					"top-4 md:top-5": padding() === "md",
				})}
			>
				<DialogCloseButton />
			</div>
		</div>
	);
};
