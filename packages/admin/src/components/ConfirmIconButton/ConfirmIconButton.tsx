import { Popover } from "@kobalte/core/popover";
import type { JSX } from "@solidjs/web";
import { TbOutlineTrash } from "solid-icons/tb";
import { type Component, createSignal, Show } from "solid-js";
import Button from "@/components/Button/Button";
import { getButtonClasses } from "@/components/Button/classes";
import { useLayer } from "@/hooks/useLayer/useLayer";
import T from "@/translations";

interface ConfirmIconButtonProps {
	label: string;
	onConfirm: () => void;
	/** Defaults to a trash icon and Delete. */
	children?: JSX.Element;
	variant?: "danger-ghost" | "danger-outline";
	confirmLabel?: string;
	description?: string;
	disabled?: boolean;
	disabledReason?: string;
	loading?: boolean;
}

/** Confirm beside the trigger without moving its neighbors or imposing a time limit. */
const ConfirmIconButton: Component<ConfirmIconButtonProps> = (props) => {
	// ----------------------------------------
	// State & Hooks
	const [open, setOpen] = createSignal(false);
	const layer = useLayer();
	let trigger: HTMLButtonElement | undefined;
	const disabled = () =>
		props.disabled || !!props.disabledReason || props.loading;

	// ----------------------------------------
	// Functions
	const close = () => {
		setOpen(false);
		trigger?.focus({ preventScroll: true });
	};

	// ----------------------------------------
	// Render
	return (
		<Popover
			open={open()}
			onOpenChange={setOpen}
			placement="bottom-end"
			gutter={4}
		>
			<Popover.Trigger
				ref={trigger}
				type="button"
				class={getButtonClasses({
					size: "xs",
					variant: props.variant ?? "danger-ghost",
					shape: "square",
					loading: props.loading,
				})}
				aria-label={props.label}
				title={props.disabledReason ?? props.label}
				disabled={disabled()}
				aria-busy={props.loading ? "true" : undefined}
			>
				<Show when={props.loading}>
					<span class="loading-overlay" aria-hidden="true" />
				</Show>
				{props.children ?? <TbOutlineTrash size={14} aria-hidden="true" />}
			</Popover.Trigger>
			<Popover.Portal>
				<Popover.Content
					data-kb-top-layer
					onEscapeKeyDown={close}
					class="floating-panel z-70 w-60 max-w-[calc(100vw-2rem)] max-h-[min(80dvh,var(--kb-popper-content-available-height))] overflow-y-auto p-3"
					style={{ "z-index": layer ? layer() + 1 : undefined }}
				>
					<Popover.Title class="text-sm font-medium text-title wrap-anywhere">
						{props.label}
					</Popover.Title>
					<Show when={props.description}>
						<Popover.Description class="mt-1 text-xs text-body">
							{props.description}
						</Popover.Description>
					</Show>
					<div class="mt-3 flex flex-wrap justify-end gap-2">
						<Button
							ref={(button) => {
								queueMicrotask(() => {
									if (open()) button.focus({ preventScroll: true });
								});
							}}
							onKeyDown={(event) => {
								if (event.key === "Tab" && event.shiftKey) close();
							}}
							size="sm"
							variant="outline"
							onClick={close}
						>
							{T()("common.cancel")}
						</Button>
						<Button
							size="sm"
							variant="danger"
							onKeyDown={(event) => {
								if (event.key === "Tab" && !event.shiftKey) close();
							}}
							disabled={disabled()}
							onClick={() => {
								close();
								props.onConfirm();
							}}
						>
							{props.confirmLabel ?? T()("common.delete")}
						</Button>
					</div>
				</Popover.Content>
			</Popover.Portal>
		</Popover>
	);
};

export default ConfirmIconButton;
