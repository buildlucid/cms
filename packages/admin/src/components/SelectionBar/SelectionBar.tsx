import { TbOutlineX } from "solid-icons/tb";
import {
	type Component,
	createMemo,
	createSignal,
	For,
	onCleanup,
	onSettled,
	Show,
} from "solid-js";
import ActionIcon, {
	type ActionIconName,
} from "@/components/ActionIcon/ActionIcon";
import ActionMenu, {
	type ActionMenuItem,
} from "@/components/ActionMenu/ActionMenu";
import Button, { type ButtonVariant } from "@/components/Button/Button";
import T from "@/translations";

export interface SelectionBarAction {
	label: string;
	icon: ActionIconName;
	/** Destructive actions come last and keep their warning color in the overflow menu. */
	variant?: ButtonVariant;
	onSelect: () => void;
}

const ESCAPE_TARGETS =
	'[role="menu"], [role="listbox"], [role="dialog"], [role="alertdialog"], [data-popper-positioner], [contenteditable], input:not([type="checkbox"]), textarea, select';

/** Keeps frequent batch actions in reach without making a destructive action the default. */
const SelectionBar: Component<{
	count: number;
	actions: SelectionBarAction[];
	onClear: () => void;
	loading?: boolean;
}> = (props) => {
	// ----------------------------------------
	// State & Hooks
	const [wide, setWide] = createSignal(false);
	let bar: HTMLDivElement | undefined;
	let origin = document.activeElement;

	// ----------------------------------------
	// Memos
	const actions = createMemo(() =>
		[...props.actions].sort(
			(a, b) => Number(a.variant === "danger") - Number(b.variant === "danger"),
		),
	);
	const visible = createMemo(() => {
		const limit = wide() ? 3 : 1;
		return actions().slice(0, limit);
	});
	const extra = createMemo<ActionMenuItem[]>(() =>
		actions()
			.slice(visible().length)
			.map((action) => ({
				type: "button",
				label: action.label,
				icon: action.icon,
				onClick: action.onSelect,
				variant: action.variant === "danger" ? "danger" : undefined,
				disabled: props.loading,
			})),
	);

	// ----------------------------------------
	// Handlers
	const clear = () => {
		if (
			bar?.contains(document.activeElement) &&
			origin instanceof HTMLElement &&
			origin.isConnected
		) {
			origin.focus({ preventScroll: true });
		}
		props.onClear();
	};
	const onKeyDown = (event: KeyboardEvent) => {
		if (
			event.key !== "Escape" ||
			props.loading ||
			event.defaultPrevented ||
			event.isComposing
		) {
			return;
		}
		if (
			!(event.target instanceof Element) ||
			event.target.closest(ESCAPE_TARGETS)
		) {
			return;
		}
		if (
			event.target !== document.body &&
			!event.target.closest("[data-page-layout-root]")
		) {
			return;
		}
		event.preventDefault();
		clear();
	};

	// ----------------------------------------
	// Effects
	//* Measure the actual space beside the sidebar and the docked agent.
	onSettled(() => {
		if (!bar || typeof ResizeObserver === "undefined") return;
		const observer = new ResizeObserver(([entry]) => {
			if (entry) setWide(entry.contentRect.width >= 760);
		});
		observer.observe(bar);
		return () => observer.disconnect();
	});
	window.addEventListener("keydown", onKeyDown);
	onCleanup(() => window.removeEventListener("keydown", onKeyDown));

	// ----------------------------------------
	// Render
	return (
		<div
			ref={bar}
			data-selection-bar
			onFocusIn={(event) => {
				if (
					event.relatedTarget instanceof HTMLElement &&
					event.relatedTarget.closest("[data-page-layout-root]") &&
					!event.relatedTarget.closest(
						"[data-popper-positioner], [role=dialog], [role=alertdialog]",
					) &&
					!bar?.contains(event.relatedTarget)
				) {
					origin = event.relatedTarget;
				}
			}}
			class="fixed bottom-[calc(var(--spacing-mobile-nav)+--spacing(2))] md:bottom-5.5 inset-s-0 md:inset-s-navigation inset-e-agent-panel md:me-4 flex justify-center items-center z-36 pointer-events-none px-4"
		>
			<div class="pointer-events-auto flex max-w-full items-center gap-1 rounded-xl border border-border bg-card p-1.5 shadow-floating animate-rise-in">
				<Button
					variant="ghost"
					size="sm"
					shape="square"
					onClick={clear}
					loading={props.loading}
					aria-label={T()("common.clear.selection")}
					tooltip={T()("common.clear.selection")}
				>
					<TbOutlineX size={15} />
				</Button>
				<p
					role="status"
					class="min-w-0 pe-1 text-ui leading-4 font-medium tabular-nums text-title"
				>
					{T()("common.selected.count", { count: props.count })}
				</p>
				<Show when={visible().length}>
					<span class="mx-1 h-5 w-px shrink-0 bg-border" aria-hidden="true" />
				</Show>
				<For each={visible()}>
					{(action) => (
						<Button
							size="sm"
							variant="toolbar"
							onClick={action.onSelect}
							disabled={props.loading}
						>
							<ActionIcon icon={action.icon} size={16} />
							{action.label}
						</Button>
					)}
				</For>
				<ActionMenu
					variant="ghost"
					size="sm"
					placement="top-end"
					gutter={15}
					actions={extra()}
					aria-label={T()("common.selection.actions")}
				/>
			</div>
		</div>
	);
};

export default SelectionBar;
