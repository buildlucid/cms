import type { JSX } from "@solidjs/web";
import { TbOutlineChevronDown } from "solid-icons/tb";
import { type Component, Show } from "solid-js";
import Button, {
	type ButtonProps,
	type ButtonSize,
	type ButtonVariant,
} from "@/components/Button/Button";
import Menu from "@/components/Menu/Menu";
import T from "@/translations";

export interface SplitButtonProps {
	label: string;
	onClick: () => void;
	menu?: () => JSX.Element;
	menuLabel?: string;
	permission?: ButtonProps["permission"];
	/** @default "primary" */
	variant?: ButtonVariant;
	/** @default "md" */
	size?: ButtonSize;
	loading?: boolean;
	/** Disables only the main action. Other actions can still be available. */
	disabled?: boolean;
}

const SplitButton: Component<SplitButtonProps> = (props) => {
	// ----------------------------------------
	// Render
	return (
		<div data-split-button class="split-button">
			<Button
				variant={props.variant}
				size={props.size}
				loading={props.loading}
				disabled={props.disabled}
				onClick={props.onClick}
				permission={props.permission}
			>
				{props.label}
			</Button>
			<Show when={props.menu}>
				<Menu.Root placement="bottom-end">
					<Menu.Trigger
						variant={props.variant ?? "primary"}
						size={props.size}
						shape="square"
						loading={props.loading}
						aria-label={props.menuLabel ?? T()("common.options")}
					>
						<TbOutlineChevronDown size={12} />
					</Menu.Trigger>
					<Menu.Content>{props.menu?.()}</Menu.Content>
				</Menu.Root>
			</Show>
		</div>
	);
};

export default SplitButton;
