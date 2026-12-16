import type { JSX } from "@solidjs/web";
import { type Component, createSignal } from "solid-js";
import Button, { type ButtonSize } from "@/components/Button/Button";
import T from "@/translations";

/** Keep one-time codes visible until the person confirms they saved them. */
const ConfirmActionButton: Component<{
	children: JSX.Element;
	onConfirm: () => void;
	confirmationText?: string;
	size?: ButtonSize;
	class?: string;
}> = (props) => {
	// ----------------------------------------
	// State & Hooks
	const [confirming, setConfirming] = createSignal(false);

	// ----------------------------------------
	// Render
	return (
		<Button
			size={props.size ?? "sm"}
			class={props.class}
			onBlur={() => setConfirming(false)}
			onKeyDown={(event) => {
				if (event.key === "Enter" && event.repeat) event.preventDefault();
				if (event.key !== "Escape" || !confirming()) return;
				event.preventDefault();
				event.stopPropagation();
				setConfirming(false);
			}}
			onClick={(event) => {
				if (!confirming()) {
					event.currentTarget.focus({ preventScroll: true });
					setConfirming(true);
					return;
				}
				setConfirming(false);
				props.onConfirm();
			}}
		>
			<span aria-live="polite">
				{confirming()
					? (props.confirmationText ?? T()("common.confirmations.close"))
					: props.children}
			</span>
		</Button>
	);
};

export default ConfirmActionButton;
