import classNames from "classnames";
import { TbOutlineChevronDown } from "solid-icons/tb";
import { type Component, createMemo, For } from "solid-js";
import Menu from "@/components/Menu/Menu";
import type { QueryStateResponse } from "@/hooks/useQueryState/useQueryState";
import T from "@/translations";

export interface PerPageSelectProps {
	/** @default [10, 25, 50] */
	options?: number[];
	queryState: QueryStateResponse;
	disabled?: boolean;
	class?: string;
}

/**
 * A menu for choosing how many results to show per page.
 *
 * @example
 * ```tsx
 * import { PerPageSelect } from "@lucidcms/admin/components";
 *
 * return <PerPageSelect queryState={queryState} options={[20, 50, 100]} />;
 * ```
 */
const PerPageSelect: Component<PerPageSelectProps> = (props) => {
	// ----------------------------------
	// Memos
	const options = createMemo(() =>
		props.options?.length ? props.options : [10, 25, 50],
	);
	const currentPerPage = createMemo(
		() => props.queryState.pagination().perPage,
	);

	// ----------------------------------
	// Render
	return (
		<Menu.Root>
			<Menu.Trigger
				data-per-page-select
				disabled={props.disabled}
				variant="outline"
				size="sm"
				class={classNames("shrink-0", props.class)}
			>
				<span>
					{T()("common.per.page", {
						count: currentPerPage(),
					})}
				</span>
				<TbOutlineChevronDown size={13} class="shrink-0 text-icon" />
			</Menu.Trigger>
			<Menu.Content>
				<For each={options()}>
					{(perPage) => (
						<Menu.Item
							selected={currentPerPage() === perPage}
							onSelect={() => props.queryState.setPerPage(perPage)}
							textValue={String(perPage)}
						>
							{perPage}
						</Menu.Item>
					)}
				</For>
			</Menu.Content>
		</Menu.Root>
	);
};

export default PerPageSelect;
