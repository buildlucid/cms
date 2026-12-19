import classNames from "classnames";
import { TbOutlinePencil, TbOutlineX } from "solid-icons/tb";
import { type Component, Show } from "solid-js";
import Button from "@/components/Button/Button";
import T from "@/translations";

const PickerActions: Component<{
	disabled?: boolean;
	multiple?: boolean;
	editLabel?: string;
	removeLabel?: string;
	describedBy?: string;
	onEdit?: () => void;
	onRemove: () => void;
}> = (props) => {
	// ----------------------------------------
	// Functions
	/** Keep keyboard focus at the same position, or on the picker when its last row goes. */
	const remove = (button: HTMLButtonElement) => {
		const group = button.closest("[data-picker-field]");
		const index = group
			? Array.from(group.querySelectorAll("[data-picker-remove]")).indexOf(
					button,
				)
			: -1;
		props.onRemove();
		if (!group || index < 0) return;
		queueMicrotask(() => {
			if (!group.isConnected || document.activeElement !== document.body) {
				return;
			}
			const remaining = group.querySelectorAll<HTMLElement>(
				"[data-picker-remove]",
			);
			const next =
				remaining[Math.min(index, remaining.length - 1)] ??
				group.querySelector<HTMLElement>("[data-field-action]:enabled");
			next?.focus();
		});
	};

	// ----------------------------------------
	// Render
	return (
		<Show when={!props.disabled}>
			<div
				class={classNames("flex shrink-0 items-center gap-1", {
					"reveal-actions": !props.multiple,
				})}
			>
				<Show when={props.onEdit}>
					{(onEdit) => (
						<Button
							variant="ghost"
							size="xs"
							shape="square"
							data-field-action=""
							aria-haspopup="dialog"
							tooltip={props.editLabel ?? T()("common.edit")}
							onClick={onEdit()}
						>
							<TbOutlinePencil size={15} aria-hidden="true" />
						</Button>
					)}
				</Show>
				<Button
					variant="danger-ghost"
					size="xs"
					shape="square"
					data-picker-remove=""
					aria-describedby={props.describedBy}
					tooltip={
						props.removeLabel ??
						(props.multiple ? T()("common.remove") : T()("common.clear"))
					}
					onClick={(event) => remove(event.currentTarget)}
				>
					<TbOutlineX size={15} aria-hidden="true" />
				</Button>
			</div>
		</Show>
	);
};

export default PickerActions;
