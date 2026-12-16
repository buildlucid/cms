import { Pagination as KobPagination } from "@kobalte/core/pagination";
import type { ResponseBody } from "@types";
import classNames from "classnames";
import { TbOutlineChevronLeft, TbOutlineChevronRight } from "solid-icons/tb";
import {
	type Component,
	createEffect,
	createMemo,
	createSignal,
	Match,
	Show,
	Switch,
} from "solid-js";
import PerPageSelect from "@/components/PerPageSelect/PerPageSelect";
import { useMediaQuery } from "@/hooks/useMediaQuery/useMediaQuery";
import type { QueryStateResponse } from "@/hooks/useQueryState/useQueryState";
import T from "@/translations";

export type PaginationVariant = "footer" | "inline";

export type PaginationPadding = "none" | "sm" | "md";

export interface PaginationProps {
	/** The `pagination` from a list response. */
	pagination?: ResponseBody<unknown>["pagination"];
	/** Shows a skeleton in place of the summary, for a first load with no `pagination` yet. */
	loading?: boolean;
	queryState: QueryStateResponse;
	/** Names this set of page controls when several lists share a page. */
	"aria-label"?: string;
	/** Adds a page size menu beside the range. Pass true for the default sizes. */
	perPage?: boolean | number[];
	/** `inline` is for use inside a card. @default "footer" */
	variant?: PaginationVariant;
	/** @default "none" */
	padding?: PaginationPadding;
	/** Renders nothing when there are no results. */
	hideWhenEmpty?: boolean;
	class?: string;
}

/**
 * Page controls and a results summary for a list.
 *
 * @example
 * ```tsx
 * import { Pagination } from "@lucidcms/admin/components";
 *
 * return (
 * 	<Pagination
 * 		pagination={redirects.data?.pagination}
 * 		loading={redirects.isLoading}
 * 		queryState={queryState}
 * 		padding="md"
 * 	/>
 * );
 * ```
 */
const Pagination: Component<PaginationProps> = (props) => {
	// -------------------------------------
	// State & Hooks
	let pager: HTMLElement | undefined;
	const narrow = useMediaQuery("(width < 26rem)");
	//* follows the response's page, and holds a pick until the next response
	const [page, setPage] = createSignal(
		() => props.pagination?.currentPage ?? 1,
	);

	// -------------------------------------
	// Memos
	const variant = createMemo(() => props.variant ?? "footer");
	const padding = createMemo(() => props.padding ?? "none");
	const range = createMemo(() => {
		const { currentPage = 1, perPage = 0, total = 0 } = props.pagination ?? {};
		return {
			start: Math.min((currentPage - 1) * perPage + 1, total),
			end: Math.min(currentPage * perPage, total),
			total,
		};
	});
	const lastPage = createMemo(() => {
		return props.pagination?.lastPage ?? 1;
	});
	const showPages = () => lastPage() > 1 && !props.loading;
	const isEmpty = createMemo(() => (props.pagination?.total ?? 0) === 0);

	const buttonClass =
		"flex min-h-8 min-w-8 px-1 tabular-nums pointer-coarse:min-h-9 items-center justify-center rounded-md text-xs text-muted enabled:hover:bg-card-hover enabled:hover:text-title transition-colors disabled:opacity-40 focus-ring";

	// -------------------------------------
	// Effects
	//* Returning from a shorter last page can push the focused button below a sticky footer.
	createEffect(
		() => props.pagination?.currentPage,
		() => {
			pager?.querySelector<HTMLElement>(":focus-visible")?.scrollIntoView({
				block: "nearest",
				inline: "nearest",
			});
		},
	);

	// -------------------------------------
	// Handlers
	const changePage = (next: number) => {
		const trigger = document.activeElement;
		props.queryState.setPage(next);
		setPage(next);

		//* Keep a usable arrow focused for repeated paging. At either end, or when
		//* the range replaces a numbered button, follow the new current page.
		if (!trigger || !pager?.contains(trigger)) return;
		queueMicrotask(() => {
			if (trigger.isConnected && !trigger.matches(":disabled")) return;
			pager?.querySelector<HTMLElement>('[aria-current="page"]')?.focus();
		});
	};

	// -------------------------------------
	// Render
	return (
		<Show when={!(props.hideWhenEmpty && isEmpty())}>
			<footer
				data-pagination
				class={classNames(
					"@container/pagination shrink-0",
					{
						"max-md:hidden": !showPages(),
						"relative before:absolute before:inset-x-0 before:-top-px before:border-t before:border-line":
							variant() === "footer",
						"px-3 py-2.5": variant() === "footer" && padding() === "sm",
						"px-4 py-3 md:px-6": variant() === "footer" && padding() === "md",
						//* a card's own edge already separates it, so only lead the control
						"mt-4": variant() === "inline" && padding() === "none",
						"px-4 pt-4": variant() === "inline" && padding() === "sm",
						"px-4 md:px-6 pt-4 md:pt-6":
							variant() === "inline" && padding() === "md",
					},
					props.class,
				)}
			>
				{/* as tall as the page buttons, so the footer keeps its height when they come and go */}
				<div class="flex min-h-8 flex-wrap items-center justify-between gap-x-3 gap-y-2">
					<div class="max-md:sr-only flex grow flex-wrap items-center justify-between gap-x-3 gap-y-2 @xl/pagination:justify-start">
						<span
							class="text-xs text-muted tabular-nums"
							role="status"
							aria-busy={props.loading ? "true" : undefined}
						>
							<Switch>
								<Match when={props.loading}>
									<span class="skeleton block w-20" aria-hidden="true">
										&nbsp;
									</span>
								</Match>
								{/* nothing has loaded, so there is nothing to count */}
								<Match when={props.pagination === undefined}>&nbsp;</Match>
								<Match when={range().total === 0}>
									{T()("empty.states.pagination")}
								</Match>
								<Match when={range().total > 0}>
									{T()("pagination.summary", range())}
								</Match>
							</Switch>
						</span>
						<Show when={props.perPage}>
							<PerPageSelect
								class="max-md:hidden"
								queryState={props.queryState}
								options={
									Array.isArray(props.perPage) ? props.perPage : undefined
								}
							/>
						</Show>
					</div>
					<Show when={showPages()}>
						<KobPagination
							ref={pager}
							aria-label={props["aria-label"] ?? T()("pagination.label")}
							class="w-full max-w-full md:@xl/pagination:w-auto [&>ul]:flex [&>ul]:flex-wrap [&>ul]:items-center [&>ul]:gap-0.5 [&_li:first-child]:me-auto [&_li:last-child]:ms-auto"
							page={page()}
							onPageChange={changePage}
							count={lastPage()}
							siblingCount={narrow() ? 0 : 1}
							fixedItems
							itemComponent={(itemProps) => (
								<KobPagination.Item
									class={classNames(
										buttonClass,
										"data-current:bg-primary-low data-current:font-semibold data-current:text-primary-low-foreground",
									)}
									aria-label={T()("pagination.page", {
										number: itemProps.page,
									})}
									page={itemProps.page}
								>
									{itemProps.page}
								</KobPagination.Item>
							)}
							ellipsisComponent={() => (
								<KobPagination.Ellipsis class="size-4 text-xs text-muted flex items-center justify-center">
									…
								</KobPagination.Ellipsis>
							)}
						>
							<KobPagination.Previous
								class={buttonClass}
								aria-label={T()("pagination.previous")}
							>
								<TbOutlineChevronLeft size={14} class="rtl:-scale-x-100" />
							</KobPagination.Previous>
							<KobPagination.Items />
							<KobPagination.Next
								class={buttonClass}
								aria-label={T()("pagination.next")}
							>
								<TbOutlineChevronRight size={14} class="rtl:-scale-x-100" />
							</KobPagination.Next>
						</KobPagination>
					</Show>
				</div>
			</footer>
		</Show>
	);
};

export default Pagination;
