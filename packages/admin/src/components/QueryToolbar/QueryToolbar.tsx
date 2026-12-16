import type { JSX } from "@solidjs/web";
import classNames from "classnames";
import { TbOutlineRefresh } from "solid-icons/tb";
import { type Component, createMemo, createSignal, Show } from "solid-js";
import Button from "@/components/Button/Button";
import FilterPanel, {
	type FilterField,
	type FilterPreset,
} from "@/components/FilterPanel/FilterPanel";
import FilterToggle from "@/components/FilterToggle/FilterToggle";
import PerPageSelect from "@/components/PerPageSelect/PerPageSelect";
import QuerySort, {
	type QuerySortProps,
} from "@/components/QuerySort/QuerySort";
import ShowDeletedToggle from "@/components/ShowDeletedToggle/ShowDeletedToggle";
import type { QueryStateResponse } from "@/hooks/useQueryState/useQueryState";
import T from "@/translations";
import { createListSearch } from "./list-search";
import ListSearch from "./parts/ListSearch";

export type QueryToolbarPadding = "none" | "sm" | "md";

export interface QueryControlsProps {
	queryState: QueryStateResponse;
	/** Adds a filter button and panel. */
	filterFields?: FilterField[];
	/** What is being filtered, shown in the filter panel's heading. */
	filterSubject?: string;
	/** Shows `filterSubject` as given, instead of sentence case. */
	preserveFilterSubjectCase?: boolean;
	filterPresets?: FilterPreset[];
	/** Controls whether the filter panel is open. */
	filtersOpen?: boolean;
	onFiltersOpenChange?: (_open: boolean) => void;
	/** Adds a sort menu. */
	sorts?: QuerySortProps["sorts"];
	/** Adds a page size menu. Pass `true` for the default sizes. */
	perPage?: boolean | number[];
	/** Adds a refresh button. */
	onRefresh?: () => void;
	/** Replaces the default filter reset. */
	onResetFilters?: () => void;
}

export interface QueryToolbarProps extends QueryControlsProps {
	/** Show quick search for the given filter key, or the first searchable field with true. */
	search?: boolean | string;
	/** Adds a "show deleted" toggle button. Requires `onShowDeletedChange`. */
	showDeleted?: boolean;
	onShowDeletedChange?: (_value: boolean) => void;
	/** Use `none` when the toolbar sits above a card rather than inside one. @default "md" */
	padding?: QueryToolbarPadding;
	/** Adds padding above the toolbar. */
	paddingTop?: boolean;
	class?: string;
	/** Controls that set the list's scope, shown before search and filters. */
	children?: JSX.Element;
}

/**
 * Filter, sort and page size controls for a list.
 *
 * @example
 * ```tsx
 * import { QueryToolbar } from "@lucidcms/admin/components";
 * import { useTranslation } from "@lucidcms/admin/hooks";
 *
 * const { t } = useTranslation();
 *
 * return (
 * 	<QueryToolbar
 * 		queryState={queryState}
 * 		filterSubject={t("redirects.title")}
 * 		filterFields={[{ key: "from", label: t("redirects.from"), type: "text" }]}
 * 		sorts={[{ key: "createdAt", label: t("common.created.at") }]}
 * 		perPage
 * 		onRefresh={() => redirects.refetch()}
 * 	/>
 * );
 * ```
 */
const QueryToolbar: Component<QueryToolbarProps> = (props) => {
	// ----------------------------------------
	// State
	const [isRefreshing, setIsRefreshing] = createSignal(false);
	const [internalFilterPanelOpen, setInternalFilterPanelOpen] =
		createSignal(false);

	// ----------------------------------------
	// Memos
	const search = createListSearch(props, () => props.search);
	const filterFields = createMemo(() => props.filterFields);
	const filterPanelOpen = createMemo(
		() => props.filtersOpen ?? internalFilterPanelOpen(),
	);

	// ----------------------------------------
	// Functions
	const handleRefresh = () => {
		setIsRefreshing(true);
		props.onRefresh?.();
		setTimeout(() => {
			setIsRefreshing(false);
		}, 1000);
	};
	const setFilterPanelOpen = (open: boolean) => {
		if (props.onFiltersOpenChange) props.onFiltersOpenChange(open);
		else setInternalFilterPanelOpen(open);
	};

	// ----------------------------------------
	// Render
	return (
		<div
			data-query-toolbar
			class={classNames(
				"@container/toolbar w-full flex flex-col gap-3",
				{
					"px-4 pb-4": props.padding === "sm",
					"px-4 md:px-6 pb-4 md:pb-6":
						props.padding === undefined || props.padding === "md",
					"pt-4": props.paddingTop && props.padding === "sm",
					"pt-4 md:pt-6":
						props.paddingTop &&
						(props.padding === undefined || props.padding === "md"),
				},
				props.class,
			)}
		>
			<div class="flex flex-wrap items-center gap-2">
				<div class="grid w-full min-w-0 grid-flow-col auto-cols-fr items-center gap-2 empty:hidden @lg/toolbar:flex @lg/toolbar:w-auto">
					{props.children}
				</div>
				<div
					class={
						search.field()
							? "flex min-w-0 grow basis-84 flex-wrap items-center gap-2"
							: "contents"
					}
				>
					<Show keyed when={search.field()}>
						{(field) => (
							<div class="flex min-w-0 basis-full @md/toolbar:min-w-44 @md/toolbar:flex-1">
								<ListSearch
									field={field}
									queryState={props.queryState}
									advanced={search.advanced()}
									onOpenFilters={() => setFilterPanelOpen(true)}
								/>
							</div>
						)}
					</Show>
					<div class="flex min-w-0 flex-wrap gap-2 items-center empty:hidden">
						<Show when={filterFields()}>
							{(fields) => (
								<FilterToggle
									open={filterPanelOpen()}
									onOpenChange={setFilterPanelOpen}
									queryState={props.queryState}
									disabled={fields().length === 0}
									count={props.search ? search.count() : undefined}
									onReset={() => {
										if (props.onResetFilters) props.onResetFilters();
										else props.queryState.resetFilters();
									}}
								/>
							)}
						</Show>
						<Show when={props.sorts}>
							{(sorts) => (
								<QuerySort sorts={sorts()} queryState={props.queryState} />
							)}
						</Show>
						<Show
							when={
								props.showDeleted !== undefined &&
								props.onShowDeletedChange !== undefined
							}
						>
							<ShowDeletedToggle
								value={props.showDeleted ?? false}
								onChange={(value) => props.onShowDeletedChange?.(value)}
							/>
						</Show>
					</div>
					<div class="ms-auto flex flex-wrap gap-2 items-center justify-end empty:hidden">
						<Show when={props.onRefresh !== undefined}>
							<Button
								variant="outline"
								size="sm"
								shape="square"
								type="button"
								onClick={handleRefresh}
								disabled={isRefreshing()}
								aria-label={T()("common.refresh")}
							>
								<TbOutlineRefresh
									size={12}
									class={classNames({
										"animate-spin": isRefreshing(),
									})}
								/>
							</Button>
						</Show>
						<Show when={props.perPage !== undefined && props.perPage !== false}>
							<PerPageSelect
								options={
									Array.isArray(props.perPage) ? props.perPage : undefined
								}
								queryState={props.queryState}
							/>
						</Show>
					</div>
				</div>
			</div>
			<Show when={filterFields()}>
				{(fields) => (
					<FilterPanel
						open={filterPanelOpen()}
						onOpenChange={setFilterPanelOpen}
						subject={props.filterSubject ?? ""}
						fields={fields()}
						queryState={props.queryState}
						preserveSubjectCase={props.preserveFilterSubjectCase}
						presets={props.filterPresets}
						embedded={props.padding === "none"}
						padding={props.padding === "sm" ? "sm" : "md"}
						class={props.padding === "none" ? "mb-0!" : undefined}
					/>
				)}
			</Show>
		</div>
	);
};

export default QueryToolbar;
