import type { JSX } from "@solidjs/web";
import { TbOutlineRefresh } from "solid-icons/tb";
import {
	type Component,
	createContext,
	createEffect,
	createSignal,
	useContext,
} from "solid-js";
import Menu from "@/components/Menu/Menu";
import PageLayout, {
	type PageLayoutHeaderProps,
} from "@/components/PageLayout/PageLayout";
import Pagination, {
	type PaginationProps,
} from "@/components/Pagination/Pagination";
import type { QueryControlsProps } from "@/components/QueryToolbar/QueryToolbar";
import Table, { type TableRootProps } from "@/components/Table/Table";
import type { TableRowId } from "@/hooks/useTableSelection/useTableSelection";
import T from "@/translations";
import ListingControls from "./parts/ListingControls";

export interface ListingProps
	extends
		QueryControlsProps,
		Pick<
			PageLayoutHeaderProps,
			"title" | "description" | "backHref" | "loading" | "actions" | "children"
		> {
	onRefresh: () => void;
	/** Replaces the count badge and description with a summary of the matching entries. */
	summary?: (_total: number) => string;
	/** View controls opposite Filter and Sort in the listing toolbar. */
	toolbarActions?: JSX.Element;
	/** Defaults to the first searchable text field. */
	searchKey?: string;
}

const ListingContext = createContext<{
	controls: Pick<
		ListingProps,
		"queryState" | "perPage" | "onRefresh" | "title"
	>;
	setTotal: (_total: number | undefined) => void;
}>();

/** Connects the page controls to the list that owns the query. */
const ListingRoot: Component<ListingProps> = (props) => {
	// ----------------------------------------
	// State & Hooks
	const [total, setTotal] = createSignal<number>();

	// ----------------------------------------
	// Render
	return (
		<ListingContext value={{ controls: props, setTotal }}>
			<ListingControls {...props} total={total()} />
			<PageLayout.Body>{props.children}</PageLayout.Body>
		</ListingContext>
	);
};

/** Provides the page's sort state and view actions to its table. */
const ListingTable = <TRow extends { id: TableRowId }>(
	props: Omit<TableRootProps<TRow>, "queryState"> & {
		sortable?: boolean;
	},
): JSX.Element => {
	// ----------------------------------------
	// State & Hooks
	const listing = useListing();

	// ----------------------------------------
	// Render
	return (
		<Table.Root
			{...props}
			queryState={props.sortable === false ? undefined : listing.queryState}
			menuItems={
				<>
					<Menu.Item
						icon={<TbOutlineRefresh size={15} />}
						onSelect={listing.onRefresh}
					>
						{T()("common.refresh")}
					</Menu.Item>
					{props.menuItems}
				</>
			}
		/>
	);
};

/** Uses the list response for both the title count and the page range. */
const ListingFooter: Component<
	Pick<PaginationProps, "pagination" | "loading">
> = (props) => {
	// ----------------------------------------
	// State & Hooks
	const { controls, setTotal } = useContext(ListingContext);

	// ----------------------------------------
	// Effects
	createEffect(
		() => (props.loading ? undefined : props.pagination?.total),
		(total) => {
			setTotal(total);
		},
	);

	// ----------------------------------------
	// Render
	return (
		<Pagination
			queryState={controls.queryState}
			pagination={props.pagination}
			loading={props.loading}
			perPage={controls.perPage ?? true}
			hideWhenEmpty={!props.loading}
			aria-label={controls.title}
			padding="md"
		/>
	);
};

export const useListing = () => useContext(ListingContext).controls;

const Listing = {
	Root: ListingRoot,
	Table: ListingTable,
	Footer: ListingFooter,
};

export default Listing;
