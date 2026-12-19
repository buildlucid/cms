import { dynamic, type JSX } from "@solidjs/web";
import { TbOutlineColumns3 } from "solid-icons/tb";
import { type Component, For, Show } from "solid-js";
import Menu from "@/components/Menu/Menu";
import type { TableColumn } from "@/components/Table/TableContext";
import T from "@/translations";

interface TableColumnToggleProps {
	renderMenuItems?: () => JSX.Element;
	onlyVisible?: number;
	columns: Array<{
		index: number;
		label: string;
		icon?: TableColumn["icon"];
		include: boolean;
	}>;
	onToggle: (_index: number) => void;
}

const TableColumnToggle: Component<TableColumnToggleProps> = (props) => {
	// ----------------------------------------
	// Memos
	const hasColumns = () => props.columns.length > 1;

	// ----------------------------------------
	// Render
	return (
		<Show
			when={hasColumns() || props.renderMenuItems}
			fallback={<span class="sr-only">{T()("common.options")}</span>}
		>
			<Menu.Root placement="bottom-end">
				<Menu.Trigger variant="ghost" size="xs" shape="square">
					<span class="sr-only">
						{hasColumns()
							? T()("tables.columns.visibility.toggle")
							: T()("common.options")}
					</span>
					<TbOutlineColumns3 size={14} />
				</Menu.Trigger>
				<Menu.Content>
					<Show when={props.renderMenuItems?.()}>
						{(items) => (
							<>
								{items()}
								<Show when={hasColumns()}>
									<Menu.Separator />
								</Show>
							</>
						)}
					</Show>
					<For keyed={false} each={hasColumns() ? props.columns : []}>
						{(column) => {
							const Icon = dynamic(() => column().icon);
							return (
								<Menu.CheckboxItem
									icon={
										column().icon && (
											<Icon
												size={15}
												class="shrink-0 text-icon"
												aria-hidden="true"
											/>
										)
									}
									disabled={props.onlyVisible === column().index}
									checked={column().include}
									onChange={() => props.onToggle(column().index)}
									textValue={column().label}
								>
									{column().label}
								</Menu.CheckboxItem>
							);
						}}
					</For>
				</Menu.Content>
			</Menu.Root>
		</Show>
	);
};

export default TableColumnToggle;
