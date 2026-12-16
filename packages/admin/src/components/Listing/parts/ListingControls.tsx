import { TbOutlineRefresh } from "solid-icons/tb";
import { type Component, createMemo, createSignal, Show } from "solid-js";
import FilterPanel from "@/components/FilterPanel/FilterPanel";
import FilterToggle from "@/components/FilterToggle/FilterToggle";
import PageLayout from "@/components/PageLayout/PageLayout";
import QuerySort from "@/components/QuerySort/QuerySort";
import { createListSearch } from "@/components/QueryToolbar/list-search";
import ListSearch from "@/components/QueryToolbar/parts/ListSearch";
import Tooltip from "@/components/Tooltip/Tooltip";
import T from "@/translations";
import type { ListingProps } from "../Listing";

/** Search and advanced filters share the page's URL, presets and sort state. */
const ListingControls: Component<ListingProps & { total?: number }> = (
	props,
) => {
	// ----------------------------------------
	// State & Hooks
	const [open, setOpen] = createSignal(false);

	// ----------------------------------------
	// Memos
	const expanded = () => props.filtersOpen ?? open();
	const fields = createMemo(() => props.filterFields ?? []);
	const active = () => !props.queryState.filtersAreDefault();
	const search = createListSearch(props, () => props.searchKey ?? true);

	// ----------------------------------------
	// Functions
	const toggle = (value: boolean) => {
		if (props.onFiltersOpenChange) props.onFiltersOpenChange(value);
		else setOpen(value);
	};
	const reset = () => {
		if (props.onResetFilters) props.onResetFilters();
		else props.queryState.resetFilters();
	};

	// ----------------------------------------
	// Render
	return (
		<PageLayout.Header
			title={props.title}
			backHref={props.backHref}
			description={
				props.summary && props.total !== undefined
					? props.summary(props.total)
					: props.description
			}
			loading={props.loading}
			count={props.summary ? undefined : props.total}
			actions={
				<>
					<Show keyed when={search.field()}>
						{(field) => (
							<ListSearch
								field={field}
								queryState={props.queryState}
								advanced={search.advanced()}
								onOpenFilters={() => toggle(true)}
							/>
						)}
					</Show>
					{props.actions}
				</>
			}
		>
			<div data-listing-toolbar class="listing-toolbar">
				<div class="flex items-center gap-1">
					<Show when={props.filterFields}>
						<FilterToggle
							variant="listing"
							open={expanded()}
							onOpenChange={toggle}
							queryState={props.queryState}
							count={active() ? search.count() : 0}
							onReset={reset}
						/>
					</Show>
					<Show when={props.sorts}>
						{(sorts) => (
							<QuerySort
								variant="listing"
								queryState={props.queryState}
								sorts={sorts()}
							/>
						)}
					</Show>
				</div>
				<div class="ms-auto flex items-center gap-1">
					{props.toolbarActions}
					<Tooltip
						type="button"
						data-dialog-return
						class="listing-control w-8"
						onClick={props.onRefresh}
						content={T()("common.refresh")}
					>
						<TbOutlineRefresh size={15} class="shrink-0" />
					</Tooltip>
				</div>
			</div>
			<Show when={props.filterFields}>
				<FilterPanel
					open={expanded()}
					onOpenChange={toggle}
					subject={props.filterSubject ?? props.title ?? ""}
					fields={fields()}
					queryState={props.queryState}
					preserveSubjectCase={props.preserveFilterSubjectCase}
					presets={props.filterPresets}
					padding="none"
					onReset={active() ? reset : undefined}
				/>
			</Show>
		</PageLayout.Header>
	);
};

export default ListingControls;
