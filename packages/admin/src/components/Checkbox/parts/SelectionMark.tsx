import classNames from "classnames";
import { TbOutlineCheck } from "solid-icons/tb";
import { type Component, Show } from "solid-js";

/** For a whole card that already has its own focusable selection control. */
const SelectionMark: Component<{ selected: boolean }> = (props) => {
	// ----------------------------------------
	// Render
	return (
		<span
			aria-hidden="true"
			class={classNames(
				"flex size-4 shrink-0 items-center justify-center rounded-sm border",
				props.selected
					? "border-primary bg-primary text-primary-foreground"
					: "border-control bg-input",
			)}
		>
			<Show when={props.selected}>
				<TbOutlineCheck size={12} />
			</Show>
		</span>
	);
};

export default SelectionMark;
