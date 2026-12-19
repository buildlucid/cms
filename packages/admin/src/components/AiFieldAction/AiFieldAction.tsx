import classnames from "classnames";
import { TbOutlineCheck, TbOutlineWand, TbOutlineX } from "solid-icons/tb";
import { type Component, createEffect, Show } from "solid-js";
import Button from "@/components/Button/Button";
import Tooltip from "@/components/Tooltip/Tooltip";
import T from "@/translations";

/** The generation action and its draft controls share one slot in the field label. */
const AiFieldAction: Component<{
	label: string;
	tooltip: string;
	disabled?: boolean;
	disabledClickable?: boolean;
	loading?: boolean;
	quickActionActive?: boolean;
	quickActionOnHover?: boolean;
	onGenerate: (_quick: boolean) => void;
	reviewing: boolean;
	applying?: boolean;
	onAccept: () => void;
	onReject: () => void;
}> = (props) => {
	// ----------------------------------------
	// State & Hooks
	let actions: HTMLDivElement | undefined;
	let focused: HTMLElement | undefined;

	// ----------------------------------------
	// Effects
	//* Keep keyboard focus here when the controls swap, unless the editor has moved on.
	createEffect(
		() => props.reviewing,
		() => {
			if (
				focused &&
				!focused.isConnected &&
				document.activeElement === document.body
			) {
				actions
					?.querySelector<HTMLButtonElement>("button:enabled")
					?.focus({ preventScroll: true });
			}
		},
	);

	// ----------------------------------------
	// Render
	return (
		<div
			ref={actions}
			class="-my-0.5 flex items-center gap-1 pointer-coarse:-my-1"
		>
			<Show
				when={props.reviewing}
				fallback={
					<Tooltip
						type="button"
						class={classnames(
							"ai-action-button flex size-7 items-center justify-center rounded-md text-icon transition-colors hover:text-icon-hover focus-ring pointer-coarse:size-8",
							{
								"cursor-not-allowed opacity-60":
									props.disabled && !props.loading,
							},
						)}
						disabled={
							props.disabled && !props.disabledClickable && !props.loading
						}
						aria-label={props.label}
						aria-keyshortcuts="Meta+Enter Control+Enter"
						aria-disabled={props.disabled || props.loading ? "true" : undefined}
						aria-busy={props.loading ? "true" : undefined}
						content={props.tooltip}
						onKeyDown={(event) => {
							if (
								event.key !== "Enter" ||
								!(event.metaKey || event.ctrlKey) ||
								event.isComposing
							) {
								return;
							}
							event.preventDefault();
							event.stopPropagation();
							focused = event.currentTarget;
							if (!event.repeat && !props.loading) props.onGenerate(true);
						}}
						onClick={(event) => {
							focused = event.detail === 0 ? event.currentTarget : undefined;
							event.preventDefault();
							event.stopPropagation();
							if (!props.loading) {
								props.onGenerate(
									event.metaKey ||
										event.ctrlKey ||
										props.quickActionActive === true,
								);
							}
						}}
					>
						<span
							class="ai-action-button__surface pointer-events-none flex size-full items-center justify-center rounded-md border border-transparent transition-colors"
							data-loading={props.loading ? "true" : undefined}
							data-quick-action-active={
								props.quickActionActive ? "true" : undefined
							}
							data-quick-action-on-hover={
								props.quickActionOnHover ? "true" : undefined
							}
						>
							<TbOutlineWand size={15} aria-hidden="true" />
						</span>
					</Tooltip>
				}
			>
				<span role="status" class="me-1 text-xs font-normal text-muted">
					{T()("ai.draft")}
				</span>
				<Button
					size="xs"
					variant="ghost"
					shape="square"
					tooltip={T()("common.accept")}
					disabled={props.applying}
					onClick={(event) => {
						focused = event.detail === 0 ? event.currentTarget : undefined;
						props.onAccept();
					}}
				>
					<TbOutlineCheck size={15} />
				</Button>
				<Button
					size="xs"
					variant="danger-ghost"
					shape="square"
					tooltip={T()("common.reject")}
					disabled={props.applying}
					onClick={(event) => {
						focused = event.detail === 0 ? event.currentTarget : undefined;
						props.onReject();
					}}
				>
					<TbOutlineX size={15} />
				</Button>
			</Show>
		</div>
	);
};

export default AiFieldAction;
