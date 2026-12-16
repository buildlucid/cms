import { TbOutlineX } from "solid-icons/tb";
import type { Component } from "solid-js";
import T from "@/translations";

/** A separate button from the menu trigger so each value can be removed by keyboard. */
const RemoveValueButton: Component<{
	label: string;
	onRemove: () => void;
}> = (props) => {
	// ----------------------------------------
	// Render
	return (
		<button
			type="button"
			data-select-multiple-remove
			aria-label={`${T()("common.remove")} ${props.label}`}
			class="focus-ring-inset inert:hidden ms-auto flex size-6 shrink-0 pointer-coarse:size-8 items-center justify-center rounded-sm text-icon transition-colors hover:bg-danger-low hover:text-danger-low-foreground"
			onClick={() => props.onRemove()}
		>
			<TbOutlineX size={14} aria-hidden="true" />
		</button>
	);
};

export default RemoveValueButton;
