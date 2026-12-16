import { Popover } from "@kobalte/core/popover";
import type { AgentContextUsage } from "@types";
import classnames from "classnames";
import { TbOutlineX } from "solid-icons/tb";
import {
	type Component,
	createMemo,
	createSignal,
	onCleanup,
	Show,
} from "solid-js";
import Button from "@/components/Button/Button";
import { composerIconTriggerClasses } from "@/components/ComposerTriggerLabel/classes";
import T from "@/translations";
import { focusPanel } from "@/utils/focus-panel";

export interface AgentContextRingProps {
	context: AgentContextUsage;
	/** Hides the compact action while the agent is working or waiting on an answer. */
	busy: boolean;
	onCompact: () => void;
}

//* the delays let the pointer cross the gap between the ring and its popover
const openDelay = 150;
const closeDelay = 160;
const radius = 7;
const circumference = 2 * Math.PI * radius;
const tokenFormat = new Intl.NumberFormat(undefined, {
	notation: "compact",
	maximumFractionDigits: 1,
});

/**
 * How full the conversation's context is. Hovering or opening the ring explains
 * it and, once context is nearly full, offers to compact before it happens
 * automatically.
 */
const AgentContextRing: Component<AgentContextRingProps> = (props) => {
	// ----------------------------------------
	// State & Hooks
	const [mode, setMode] = createSignal<"preview" | "open">();
	let timer: ReturnType<typeof setTimeout> | undefined;
	let pinPreview = false;

	// ----------------------------------------
	// Memos
	const compacting = createMemo(() => props.context.status === "compacting");

	// ----------------------------------------
	// Functions
	//* Hover previews leave editor focus alone. A click, tap or key press keeps the panel open.
	const hover = (next: boolean) => (event: PointerEvent) => {
		if (event.pointerType !== "mouse" || mode() === "open") return;
		clearTimeout(timer);
		if ((mode() === "preview") === next) return;
		timer = setTimeout(
			() => setMode(next ? "preview" : undefined),
			next ? openDelay : closeDelay,
		);
	};
	const changeOpen = (next: boolean) => {
		clearTimeout(timer);
		setMode(next || pinPreview ? "open" : undefined);
		pinPreview = false;
	};
	const compact = () => {
		setMode(undefined);
		props.onCompact();
	};

	// ----------------------------------------
	// Effects
	onCleanup(() => clearTimeout(timer));

	// ----------------------------------------
	// Render
	return (
		<Popover
			open={mode() !== undefined}
			modal={mode() === "open"}
			onOpenChange={changeOpen}
			placement="top-end"
			gutter={8}
		>
			<Popover.Trigger
				type="button"
				class={classnames(
					composerIconTriggerClasses,
					"@max-lg/composer:hidden",
				)}
				onClick={() => {
					pinPreview = mode() === "preview";
				}}
				aria-label={T()("agent.context.label", {
					percent: props.context.percent,
				})}
				onPointerEnter={hover(true)}
				onPointerLeave={hover(false)}
			>
				<svg
					viewBox="0 0 18 18"
					aria-hidden="true"
					class={classnames("size-5", { "animate-spin": compacting() })}
				>
					<g transform="rotate(-90 9 9)" fill="none" stroke-width="2">
						<circle cx="9" cy="9" r={radius} class="stroke-icon/50" />
						<circle
							cx="9"
							cy="9"
							r={radius}
							stroke-linecap="round"
							stroke-dasharray={String(circumference)}
							stroke-dashoffset={
								compacting()
									? circumference * 0.75
									: circumference * (1 - props.context.percent / 100)
							}
							class={classnames(
								"motion-safe:transition-[stroke-dashoffset,stroke] motion-safe:duration-180",
								props.context.compactable ? "stroke-warning" : "stroke-title",
							)}
						/>
					</g>
				</svg>
			</Popover.Trigger>
			<Popover.Portal>
				<Popover.Content
					class="floating-panel scrollbar z-70 w-72 max-w-[calc(100vw-2rem)] max-h-(--kb-popper-content-available-height) overflow-y-auto p-3 focus:outline-hidden"
					onOpenAutoFocus={focusPanel}
					onPointerEnter={hover(true)}
					onPointerLeave={hover(false)}
				>
					<div class="flex items-center gap-2 text-xs">
						<Popover.Title class="me-auto font-medium text-title">
							{T()("agent.context.title")}
						</Popover.Title>
						<span class="tabular-nums text-body">{props.context.percent}%</span>
						<Popover.CloseButton
							type="button"
							aria-label={T()("common.close")}
							class={classnames(composerIconTriggerClasses, "-my-1.5 -me-1.5")}
						>
							<TbOutlineX size={16} aria-hidden="true" />
						</Popover.CloseButton>
					</div>
					<div
						role="progressbar"
						aria-label={T()("agent.context.title")}
						aria-valuemin={0}
						aria-valuemax={100}
						aria-valuenow={props.context.percent}
						class="mt-2 h-1.5 overflow-hidden rounded-full bg-body/10"
					>
						<div
							class={classnames(
								"h-full rounded-full motion-safe:transition-[width] motion-safe:duration-180",
								props.context.compactable ? "bg-warning" : "bg-primary",
							)}
							style={{ width: `${props.context.percent}%` }}
						/>
					</div>
					<p class="mt-2 text-xs tabular-nums text-muted">
						{T()("agent.context.tokens", {
							used: tokenFormat.format(props.context.tokens),
							limit: tokenFormat.format(props.context.tokenLimit),
						})}
					</p>
					<p class="mt-2 text-xs text-body">
						{compacting()
							? T()("agent.context.compacting")
							: T()("agent.context.description")}
					</p>
					<Show when={props.context.compactable && !props.busy}>
						<div class="mt-3 flex items-center justify-between gap-3 border-t border-border pt-3">
							<span class="text-xs text-muted">
								{T()("agent.context.compact.cost")}
							</span>
							<Button size="xs" variant="secondary" onClick={compact}>
								{T()("agent.context.compact")}
							</Button>
						</div>
					</Show>
				</Popover.Content>
			</Popover.Portal>
		</Popover>
	);
};

export default AgentContextRing;
