import { HoverCard } from "@kobalte/core/hover-card";
import type { JSX } from "@solidjs/web";
import { TbOutlineInfoCircle } from "solid-icons/tb";
import { type Component, createSignal, Show, createUniqueId } from "solid-js";
import { getButtonClasses } from "@/components/Button/classes";
import { useLayer } from "@/hooks/useLayer/useLayer";
import T from "@/translations";

type HelpTipProps = {
	copy?: string;
	tabindex?: -1 | 0;
	children?: JSX.Element;
} & (
	| { variant?: "field"; label?: string }
	| { variant: "icon" | "pill"; label: string }
);

/** Contextual help opens on hover, keyboard focus or a tap and closes on Escape or outside interaction. */
const HelpTip: Component<HelpTipProps> = (props) => {
	// ----------------------------------------
	// State & Hooks
	const descriptionId = createUniqueId();
	const [open, setOpen] = createSignal(false);
	const layer = useLayer();

	// ----------------------------------------
	// Memos
	const field = () => !props.variant || props.variant === "field";
	const triggerClass = () => {
		if (props.variant === "icon") {
			return getButtonClasses({
				variant: "ghost",
				size: "xs",
				shape: "square",
			});
		}
		if (props.variant === "pill") {
			return "inline-flex min-h-7 max-w-full min-w-0 items-center gap-1.5 rounded-full border border-border bg-input px-2.5 py-0.5 text-xs text-subtitle transition-colors hover:bg-card-hover focus-ring data-expanded:bg-card-hover pointer-coarse:min-h-8";
		}
		return "-my-0.5 flex size-6 shrink-0 items-center justify-center rounded-md text-icon transition-colors focus-ring hover:bg-card-hover hover:text-title data-expanded:bg-card-hover data-expanded:text-title pointer-coarse:-my-1.5 pointer-coarse:size-8";
	};

	// ----------------------------------------
	// Render
	return (
		<Show when={props.copy}>
			{(copy) => (
				<HoverCard
					open={open()}
					onOpenChange={setOpen}
					openDelay={300}
					closeDelay={150}
					placement="top"
					gutter={6}
				>
					<HoverCard.Trigger
						as="button"
						type="button"
						role="button"
						tabindex={props.tabindex}
						aria-label={
							props.label && field()
								? T()("fields.help", { label: props.label })
								: props.label || copy()
						}
						aria-describedby={props.label ? descriptionId : undefined}
						aria-expanded={open() ? "true" : "false"}
						onClick={() => setOpen(!open())}
						class={triggerClass()}
					>
						{props.children ?? <TbOutlineInfoCircle size={14} />}
					</HoverCard.Trigger>
					<Show when={props.label}>
						<span hidden id={descriptionId}>
							{copy()}
						</span>
					</Show>
					<HoverCard.Portal>
						<HoverCard.Content
							data-kb-top-layer
							role="tooltip"
							class="tooltip-panel w-max whitespace-pre-line"
							style={{ "z-index": layer ? layer() + 1 : undefined }}
						>
							<Show when={!field()}>
								<span class="mb-0.5 block font-semibold">{props.label}</span>
							</Show>
							{copy()}
						</HoverCard.Content>
					</HoverCard.Portal>
				</HoverCard>
			)}
		</Show>
	);
};

export default HelpTip;
