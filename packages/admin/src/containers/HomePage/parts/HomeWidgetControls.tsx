import classnames from "classnames";
import { TbOutlineEyeOff } from "solid-icons/tb";
import { type Component, For } from "solid-js";
import ReorderHandle, {
	type ReorderHandleProps,
} from "@/components/DragDrop/ReorderHandle";
import type { HomeWidgetSize } from "@/components/HomeWidgets/types";
import Tooltip from "@/components/Tooltip/Tooltip";
import T from "@/translations";

const sizeLabels = {
	sm: { short: "home.widget.size.sm.short", long: "home.widget.size.sm" },
	md: { short: "home.widget.size.md.short", long: "home.widget.size.md" },
	lg: { short: "home.widget.size.lg.short", long: "home.widget.size.lg" },
	full: { short: "home.widget.size.full.short", long: "home.widget.size.full" },
} as const satisfies Record<HomeWidgetSize, { short: string; long: string }>;

const controlClass =
	"flex h-7 min-w-7 pointer-coarse:h-9 pointer-coarse:min-w-9 items-center justify-center rounded-md text-ui transition-colors focus-ring";

/** Overview widget controls. The grip handles keyboard reordering and the cell handles dragging. */
const HomeWidgetControls: Component<{
	reorder: ReorderHandleProps;
	label: string;
	size: HomeWidgetSize;
	sizes: readonly HomeWidgetSize[];
	dropTarget: boolean;
	onResize: (size: HomeWidgetSize) => void;
	onHide: () => void;
}> = (props) => {
	// ----------------------------------------
	// Render
	return (
		<div
			class={classnames(
				"flex min-w-0 flex-wrap cursor-grab items-center gap-1 rounded-lg border bg-card p-1 [&_button]:scroll-mt-24 [&_button]:scroll-mb-24 transition-colors active:cursor-grabbing",
				{
					"border-primary": props.dropTarget,
					"border-border": !props.dropTarget,
				},
			)}
		>
			<ReorderHandle
				{...props.reorder}
				grid
				label={T()("home.widget.move", { name: props.label })}
			/>
			<span class="min-w-0 flex-1 px-1 text-ui font-medium wrap-anywhere text-title">
				{props.label}
			</span>
			<fieldset class="flex min-w-0 items-center gap-0.5 @max-xs/widget:order-last @max-xs/widget:basis-full @max-xs/widget:border-t @max-xs/widget:border-line @max-xs/widget:pt-1">
				<legend class="sr-only">
					{T()("home.widget.size.label", { name: props.label })}
				</legend>
				<For each={props.sizes}>
					{(size) => (
						<Tooltip
							type="button"
							aria-pressed={props.size === size ? "true" : "false"}
							content={T()(sizeLabels[size].long)}
							aria-label={T()(sizeLabels[size].long)}
							onClick={() => props.onResize(size)}
							class={classnames(controlClass, "px-1.5 @max-xs/widget:flex-1", {
								"bg-primary-low text-primary-low-foreground inset-ring-1 inset-ring-primary":
									props.size === size,
								"text-body hover:text-title hover:bg-card-hover":
									props.size !== size,
							})}
						>
							{T()(sizeLabels[size].short)}
						</Tooltip>
					)}
				</For>
			</fieldset>
			<span
				class="h-4 w-px shrink-0 bg-border @max-xs/widget:hidden"
				aria-hidden="true"
			/>
			<Tooltip
				type="button"
				class={classnames(
					controlClass,
					"shrink-0 text-icon hover:bg-card-hover hover:text-title",
				)}
				aria-label={T()("home.widget.hide", { name: props.label })}
				content={T()("home.widget.hide", { name: props.label })}
				onClick={() => props.onHide()}
			>
				<TbOutlineEyeOff size={14} />
			</Tooltip>
		</div>
	);
};

export default HomeWidgetControls;
