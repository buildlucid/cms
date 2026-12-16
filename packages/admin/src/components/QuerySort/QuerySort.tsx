import classNames from "classnames";
import { TbOutlineArrowsSort } from "solid-icons/tb";
import { type Component, createMemo, For } from "solid-js";
import Menu from "@/components/Menu/Menu";
import type { QueryStateResponse } from "@/hooks/useQueryState/useQueryState";
import T from "@/translations";
import { nextSortDirection, SortIndicator } from "./SortIndicator";

interface SortItemProps {
	sort: {
		label: string;
		key: string;
	};
	queryState: QueryStateResponse;
}

export interface QuerySortProps {
	sorts: Array<SortItemProps["sort"]>;
	queryState: QueryStateResponse;
	/** @default "outline" */
	variant?: "outline" | "listing";
	disabled?: boolean;
	class?: string;
}

const SortItem: Component<SortItemProps> = (props) => {
	// ----------------------------------
	// Memos
	const sort = createMemo(() => props.queryState.sorts().get(props.sort.key));

	// ----------------------------------
	// Render
	return (
		<Menu.Item
			closeOnSelect={false}
			textValue={props.sort.label}
			onSelect={() =>
				props.queryState.setSort(props.sort.key, nextSortDirection(sort()))
			}
			end={<SortIndicator direction={sort()} />}
		>
			{props.sort.label}
			<span class="sr-only">
				,{" "}
				{sort() === "asc"
					? T()("sort.ascending")
					: sort() === "desc"
						? T()("sort.descending")
						: T()("sort.none")}
			</span>
		</Menu.Item>
	);
};

/**
 * A menu for sorting a list by one or more keys.
 *
 * @example
 * ```tsx
 * import { QuerySort } from "@lucidcms/admin/components";
 * import { useTranslation } from "@lucidcms/admin/hooks";
 *
 * const { t } = useTranslation();
 *
 * return (
 * 	<QuerySort
 * 		queryState={queryState}
 * 		sorts={[
 * 			{ key: "createdAt", label: t("common.created.at") },
 * 			{ key: "updatedAt", label: t("common.updated.at") },
 * 		]}
 * 	/>
 * );
 * ```
 */
const QuerySort: Component<QuerySortProps> = (props) => {
	// ----------------------------------
	// Render
	return (
		<Menu.Root>
			<Menu.Trigger
				data-query-sort
				disabled={props.disabled}
				variant={props.variant === "listing" ? undefined : "outline"}
				size="sm"
				class={classNames(
					props.variant === "listing" && "listing-control",
					props.class,
				)}
			>
				<TbOutlineArrowsSort size={14} />
				{T()("common.sort")}
			</Menu.Trigger>
			<Menu.Content>
				<For each={props.sorts}>
					{(sort) => <SortItem sort={sort} queryState={props.queryState} />}
				</For>
			</Menu.Content>
		</Menu.Root>
	);
};

export default QuerySort;
