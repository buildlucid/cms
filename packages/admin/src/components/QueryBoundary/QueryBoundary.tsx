import type { JSX } from "@solidjs/web";
import classnames from "classnames";
import { TbOutlineAlertTriangle, TbOutlineFilterOff } from "solid-icons/tb";
import { type Component, Match, Switch } from "solid-js";
import Button from "@/components/Button/Button";
import CardState from "@/components/CardState/CardState";
import EmptyState from "@/components/EmptyState/EmptyState";
import ErrorState from "@/components/ErrorState/ErrorState";
import { focusFilterToggle } from "@/components/FilterToggle/FilterToggle";
import Skeleton from "@/components/Skeleton/Skeleton";
import StateNote from "@/components/StateNote/StateNote";
import type { QueryStateResponse } from "@/hooks/useQueryState/useQueryState";
import T from "@/translations";

/**
 * - `page`: full-size states, centered in the space the content would take.
 * - `panel`: page states in a bordered panel shared with the content, such as a table in a drawer.
 * - `inline`: one-line `StateNote`s inside a larger section.
 * - `card`: a `CardState` in its own frame, replacing a whole section such as a list of cards.
 * - `contained`: a `CardState` inside an existing frame, such as an `InfoRow.Content` with `padding="none"`.
 */
export type QueryBoundaryAppearance =
	| "page"
	| "panel"
	| "inline"
	| "card"
	| "contained";

export interface QueryBoundaryProps {
	loading?: boolean;
	error?: boolean;
	empty?: boolean;
	/** When filters are applied, shows a "no results" state with a reset button. */
	queryState?: QueryStateResponse;
	/** Replaces the default filter reset. */
	onResetFilters?: () => void;
	/** Adds a "Try again" button to the default error state. */
	onRetry?: () => void;
	/**
	 * Skeleton shapes sized like the content, built from `.skeleton` blocks. They are wrapped in `Skeleton`, which
	 * announces loading. Without them, a heading and a few lines are shown.
	 */
	loadingFallback?: JSX.Element;
	errorFallback?: JSX.Element;
	/** Use a `StateNote` for `inline`, and a `CardState` for `card` or `contained`. */
	emptyFallback?: JSX.Element;
	/** @default "page" */
	appearance?: QueryBoundaryAppearance;
	class?: string;
	children: JSX.Element;
}

/**
 * Shows a loading skeleton, error or empty state in place of its children.
 *
 * @example
 * ```tsx
 * import { QueryBoundary, StateNote } from "@lucidcms/admin/components";
 * import { useTranslation } from "@lucidcms/admin/hooks";
 *
 * const { t } = useTranslation();
 *
 * return (
 * 	<QueryBoundary
 * 		loading={redirects.isLoading}
 * 		error={redirects.isLoadingError}
 * 		empty={redirects.data?.data.length === 0}
 * 		queryState={queryState}
 * 		onRetry={() => redirects.refetch()}
 * 		appearance="inline"
 * 		emptyFallback={<StateNote>{t("redirects.empty")}</StateNote>}
 * 	>
 * 		<RedirectsTable redirects={redirects.data?.data} />
 * 	</QueryBoundary>
 * );
 * ```
 */
const QueryBoundary: Component<QueryBoundaryProps> = (props) => {
	// ----------------------------------------
	// Functions
	const filtered = () => props.queryState?.filtersAreDefault() === false;
	const page = () =>
		props.appearance === undefined ||
		props.appearance === "page" ||
		props.appearance === "panel";
	const card = () =>
		props.appearance === "contained" || props.appearance === "card";
	const byAppearance = <T,>(
		values: Record<"page" | "inline" | "contained", () => T>,
	) => values[page() ? "page" : card() ? "contained" : "inline"]();
	const resetFilters = () => {
		if (props.queryState) focusFilterToggle(props.queryState);
		if (props.onResetFilters) props.onResetFilters();
		else props.queryState?.resetFilters();
	};
	const frame = (children: JSX.Element) => (
		<div
			class={classnames({
				"flex flex-1 items-center justify-center": page(),
				"rounded-lg border border-line bg-card": props.appearance === "card",
			})}
		>
			{children}
		</div>
	);
	const stateButton = (label: string, onClick: () => void) => (
		<Button
			type="button"
			variant={byAppearance({
				page: () => "primary",
				inline: () => "ghost",
				contained: () => "outline",
			})}
			size={page() || card() ? "sm" : "xs"}
			onClick={onClick}
		>
			{label}
		</Button>
	);
	const retryButton = () =>
		props.onRetry
			? stateButton(T()("common.try.again"), props.onRetry)
			: undefined;

	// ----------------------------------------
	// Render
	return (
		<div
			data-query-boundary
			class={classnames(
				"flex min-w-0 flex-col",
				{
					"flex-1 overflow-clip rounded-md border border-border bg-card":
						props.appearance === "panel",
				},
				props.class,
			)}
		>
			<Switch fallback={props.children}>
				<Match when={props.loading}>
					<Skeleton class="flex flex-1 flex-col">
						{props.loadingFallback}
					</Skeleton>
				</Match>
				<Match when={props.error}>
					{frame(
						props.errorFallback ??
							byAppearance({
								page: () => <ErrorState actions={retryButton()} />,
								inline: () => (
									<StateNote variant="danger" action={retryButton()}>
										{T()("states.load.failed")}
									</StateNote>
								),
								contained: () => (
									<CardState
										variant="danger"
										icon={<TbOutlineAlertTriangle />}
										title={T()("errors.generic.title")}
										description={T()("states.load.failed")}
										action={retryButton()}
									/>
								),
							}),
					)}
				</Match>
				<Match when={props.empty && filtered()}>
					{frame(
						byAppearance({
							page: () => (
								<EmptyState
									icon={<TbOutlineFilterOff />}
									title={T()("empty.states.results.title")}
									description={T()("empty.states.results.description")}
									actions={stateButton(
										T()("actions.reset.filters"),
										resetFilters,
									)}
								/>
							),
							inline: () => (
								<StateNote
									action={stateButton(
										T()("actions.reset.filters"),
										resetFilters,
									)}
								>
									{T()("states.results.none")}
								</StateNote>
							),
							contained: () => (
								<CardState
									icon={<TbOutlineFilterOff />}
									title={T()("empty.states.results.title")}
									description={T()("empty.states.results.description")}
									action={stateButton(
										T()("actions.reset.filters"),
										resetFilters,
									)}
								/>
							),
						}),
					)}
				</Match>
				<Match when={props.empty}>
					{frame(
						props.emptyFallback ??
							byAppearance({
								page: () => <EmptyState />,
								inline: () => <StateNote>{T()("states.empty")}</StateNote>,
								contained: () => (
									<CardState title={T()("empty.states.entries.title")} />
								),
							}),
					)}
				</Match>
			</Switch>
		</div>
	);
};

export default QueryBoundary;
