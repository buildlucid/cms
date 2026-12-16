import {
	TbOutlineChevronDown,
	TbOutlineLayoutGrid,
	TbOutlineRotate,
} from "solid-icons/tb";
import { type Component, For } from "solid-js";
import Button from "@/components/Button/Button";
import type { HomeWidget } from "@/components/HomeWidgets/widgets";
import Menu from "@/components/Menu/Menu";
import Tooltip from "@/components/Tooltip/Tooltip";
import T from "@/translations";

/** Overview customization controls for visibility, reset and completion. */
const HomeCustomizeBar: Component<{
	menuRef: (element: HTMLElement) => void;
	widgets: Array<{ widget: HomeWidget; hidden: boolean }>;
	onToggle: (key: string, shown: boolean) => void;
	onReset: () => void;
	onCancel: () => void;
	onDone: () => void;
}> = (props) => {
	// ----------------------------------------
	// Render
	return (
		<div
			data-drag-scroll-header
			class="@container/header sticky top-(--page-layout-sticky-top) z-30 -mx-4 border-b border-line md:-mx-6"
		>
			<div class="listing-toolbar">
				<div class="flex items-center gap-1">
					<Menu.Root placement="bottom-start">
						<Menu.Trigger ref={props.menuRef} class="listing-control">
							<TbOutlineLayoutGrid size={14} aria-hidden="true" />
							{T()("home.customize.widgets")}
							<TbOutlineChevronDown size={12} aria-hidden="true" />
						</Menu.Trigger>
						<Menu.Content>
							<Menu.Label>{T()("home.customize.widgets.label")}</Menu.Label>
							<For each={props.widgets}>
								{(item) => (
									<Menu.CheckboxItem
										checked={!item.hidden}
										onChange={(checked) =>
											props.onToggle(item.widget.key, checked)
										}
									>
										{item.widget.label()}
									</Menu.CheckboxItem>
								)}
							</For>
						</Menu.Content>
					</Menu.Root>
					<Tooltip
						type="button"
						class="listing-control w-8"
						content={T()("home.customize.reset")}
						onClick={props.onReset}
					>
						<TbOutlineRotate size={15} />
					</Tooltip>
				</div>
				<div class="ms-auto flex items-center gap-1">
					<Button variant="ghost" size="sm" onClick={props.onCancel}>
						{T()("common.cancel")}
					</Button>
					<Button variant="primary" size="sm" onClick={props.onDone}>
						{T()("common.done")}
					</Button>
				</div>
			</div>
		</div>
	);
};

export default HomeCustomizeBar;
