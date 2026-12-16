import { TbOutlineEye, TbOutlineEyeOff } from "solid-icons/tb";
import { type Component, Show } from "solid-js";
import Button from "@/components/Button/Button";
import T from "@/translations";

const PasswordVisibilityButton: Component<{
	visible: boolean;
	disabled?: boolean;
	onToggle: () => void;
}> = (props) => {
	// ----------------------------------------
	// Render
	return (
		<div class="absolute end-1 top-1/2 -translate-y-1/2">
			<Button
				variant="ghost"
				shape="square"
				size="xs"
				disabled={props.disabled}
				onClick={props.onToggle}
				aria-label={
					props.visible
						? T()("common.password.hide")
						: T()("common.password.show")
				}
			>
				<Show when={props.visible} fallback={<TbOutlineEye size={16} />}>
					<TbOutlineEyeOff size={16} />
				</Show>
			</Button>
		</div>
	);
};

export default PasswordVisibilityButton;
