import { TbOutlineChevronDown } from "solid-icons/tb";
import { type Component, createMemo, For } from "solid-js";
import Menu from "@/components/Menu/Menu";
import type { ComparisonOption } from "@/hooks/useDocumentComparison/useDocumentComparison";

/**
 * A ghost version picker for a side-by-side column. Versions without content
 * are listed but can't be picked. The one open in the other column can only
 * be picked when the columns can swap.
 */
const ComparisonVersionSelect: Component<{
	label: string;
	placeholder: string;
	options: ComparisonOption[];
	value: string | undefined;
	/** The version open in the other column. */
	otherValue: string | undefined;
	/** Picking the other column's version swaps the columns instead. */
	swappable: boolean;
	onSelect: (option: ComparisonOption) => void;
}> = (props) => {
	// ----------------------------------------
	// Memos
	const selected = createMemo(() =>
		props.options.find((option) => option.key === props.value),
	);

	const value = () => selected()?.label ?? props.placeholder;

	// ----------------------------------------
	// Render
	return (
		<Menu.Root>
			<Menu.Trigger
				variant="ghost"
				size="sm"
				class="min-w-0"
				aria-label={`${props.label}, ${value()}`}
			>
				<span class="truncate">{value()}</span>
				<TbOutlineChevronDown size={13} class="text-icon" aria-hidden="true" />
			</Menu.Trigger>
			<Menu.Content class="w-72">
				<For each={props.options}>
					{(option) => (
						<Menu.Item
							disabled={
								option.versionId === null ||
								(option.key === props.otherValue && !props.swappable)
							}
							selected={option.key === props.value}
							onSelect={() => {
								if (option.key !== props.value) props.onSelect(option);
							}}
						>
							{option.label}
						</Menu.Item>
					)}
				</For>
			</Menu.Content>
		</Menu.Root>
	);
};

export default ComparisonVersionSelect;
