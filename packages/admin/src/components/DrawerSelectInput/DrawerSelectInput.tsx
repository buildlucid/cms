import type { JSX } from "@solidjs/web";
import classnames from "classnames";
import { TbOutlineChevronRight, TbOutlineX } from "solid-icons/tb";
import { type Component, Show } from "solid-js";
import Button from "@/components/Button/Button";
import Field from "@/components/Field/Field";

/** A single filter value picked in a drawer, with a separate way to clear it. */
const DrawerSelectInput: Component<{
	id: string;
	open: boolean;
	onOpen: () => void;
	disabled?: boolean;
	label?: string;
	placeholder: string;
	value?: string;
	icon?: JSX.Element;
	clearLabel: string;
	onClear: () => void;
}> = (props) => {
	// ----------------------------------
	// State & Hooks
	let trigger: HTMLButtonElement | undefined;

	// ----------------------------------
	// Render
	return (
		<Field.Root id={props.id} disabled={props.disabled}>
			<Show when={props.label}>
				<Field.Label>{props.label}</Field.Label>
			</Show>
			<div class="relative">
				<button
					ref={trigger}
					type="button"
					id={props.id}
					class="field-control flex h-9 items-center gap-2 ps-2.5 pe-9 text-start"
					onClick={props.onOpen}
					disabled={props.disabled}
					aria-haspopup="dialog"
					aria-expanded={props.open ? "true" : "false"}
					aria-label={[
						props.label || (props.value && props.placeholder),
						props.value || props.placeholder,
					]
						.filter(Boolean)
						.join(", ")}
				>
					<span aria-hidden="true" class="shrink-0 empty:hidden">
						{props.icon}
					</span>
					<span class={classnames("truncate", { "text-muted": !props.value })}>
						{props.value || props.placeholder}
					</span>
					<Show when={!props.value}>
						<TbOutlineChevronRight
							size={14}
							aria-hidden="true"
							class="absolute end-3 text-icon"
						/>
					</Show>
				</button>
				<Show when={props.value && !props.disabled}>
					<div class="absolute end-1 top-1/2 -translate-y-1/2">
						<Button
							shape="square"
							size="xs"
							variant="ghost"
							onClick={() => {
								trigger?.focus({ preventScroll: true });
								props.onClear();
							}}
							tooltip={props.clearLabel}
						>
							<TbOutlineX size={14} />
						</Button>
					</div>
				</Show>
			</div>
		</Field.Root>
	);
};

export default DrawerSelectInput;
