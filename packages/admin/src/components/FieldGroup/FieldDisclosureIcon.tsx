import { TbOutlineChevronDown } from "solid-icons/tb";
import type { Component } from "solid-js";

/** The disclosure at the end of a brick, collapsible field or repeater item. */
export const FieldDisclosureIcon: Component<{ open: boolean }> = (props) => {
	// ----------------------------------------
	// Render
	return (
		<span
			class="pointer-events-none flex size-7 shrink-0 items-center justify-center text-icon"
			aria-hidden="true"
		>
			<TbOutlineChevronDown
				size={14}
				class={[
					"motion-safe:transition-transform motion-safe:duration-120",
					{ "-rotate-90 rtl:rotate-90": !props.open },
				]}
			/>
		</span>
	);
};
