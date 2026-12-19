import { Popover } from "@kobalte/core/popover";
import {
	TbOutlineArrowDown,
	TbOutlineArrowUp,
	TbOutlineGripVertical,
} from "solid-icons/tb";
import { type Component, createSignal, createUniqueId, Show } from "solid-js";
import T, { getDirection } from "@/translations";

export interface ReorderHandleProps {
	index: number;
	count: number;
	onMove: (index: number) => void;
	disabled?: boolean;
	/** A grid also allows left and right movement. */
	grid?: boolean;
	label?: string;
	onPointerDown?: (event: PointerEvent) => void;
}

/** Drag the grip, press an arrow key or open it for the same actions on touch screens. */
const ReorderHandle: Component<ReorderHandleProps> = (props) => {
	// ----------------------------------------
	// State & Hooks
	const [open, setOpen] = createSignal(false);
	const id = createUniqueId();
	let trigger: HTMLButtonElement | undefined;

	// ----------------------------------------
	// Functions
	const disabled = () => props.disabled || props.index < 0;
	const move = (offset: -1 | 1) => {
		const next = props.index + offset;
		if (disabled() || next < 0 || next >= props.count) return;

		setOpen(false);
		props.onMove(next);
	};

	// ----------------------------------------
	// Render
	return (
		<Show when={props.count > 1}>
			{/* A native trigger leaves pointerdown available to start a drag. */}
			<button
				ref={trigger}
				type="button"
				data-reorder-handle={props.index}
				class="focus-ring relative z-1 flex size-7 pointer-coarse:size-9 shrink-0 cursor-grab touch-none select-none items-center justify-center rounded-md text-icon transition-colors hover:bg-card-hover hover:text-icon-hover active:cursor-grabbing disabled:cursor-default disabled:opacity-50"
				aria-label={
					props.label ??
					T()("common.reorder.position", {
						position: props.index + 1,
						count: props.count,
					})
				}
				aria-haspopup="dialog"
				aria-expanded={open() ? "true" : "false"}
				aria-controls={open() ? id : undefined}
				aria-keyshortcuts={
					props.grid
						? "ArrowLeft ArrowRight ArrowUp ArrowDown"
						: "ArrowUp ArrowDown"
				}
				disabled={disabled()}
				onPointerDown={(event) => {
					if (!disabled()) props.onPointerDown?.(event);
				}}
				onClick={(event) => {
					event.stopPropagation();
					setOpen(true);
				}}
				onKeyDown={(event) => {
					const rtl = getDirection() === "rtl";
					const earlier =
						event.key === "ArrowUp" ||
						(props.grid && event.key === (rtl ? "ArrowRight" : "ArrowLeft"));
					const later =
						event.key === "ArrowDown" ||
						(props.grid && event.key === (rtl ? "ArrowLeft" : "ArrowRight"));
					if (!earlier && !later) return;
					event.preventDefault();
					event.stopPropagation();
					move(earlier ? -1 : 1);
				}}
			>
				<TbOutlineGripVertical size={16} aria-hidden="true" />
			</button>
			<Popover
				modal
				open={open()}
				onOpenChange={setOpen}
				placement="bottom-start"
				gutter={4}
				getAnchorRect={() => trigger?.getBoundingClientRect()}
			>
				<Popover.Portal>
					<Popover.Content
						id={id}
						aria-label={T()("common.change.order")}
						class="floating-panel z-70 flex min-w-36 flex-col p-1"
						onCloseAutoFocus={(event) => {
							event.preventDefault();
							if (document.activeElement === document.body) {
								trigger?.focus({ preventScroll: true });
							}
						}}
					>
						<button
							type="button"
							class="reorder-action"
							disabled={props.index <= 0}
							onClick={() => move(-1)}
						>
							<TbOutlineArrowUp size={14} aria-hidden="true" />
							{T()(props.grid ? "common.move.earlier" : "common.move.up")}
						</button>
						<button
							type="button"
							class="reorder-action"
							disabled={props.index >= props.count - 1}
							onClick={() => move(1)}
						>
							<TbOutlineArrowDown size={14} aria-hidden="true" />
							{T()(props.grid ? "common.move.later" : "common.move.down")}
						</button>
					</Popover.Content>
				</Popover.Portal>
			</Popover>
		</Show>
	);
};

export default ReorderHandle;
