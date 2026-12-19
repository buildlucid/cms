import type { JSX } from "@solidjs/web";
import classNames from "classnames";
import { type Component, For, Show } from "solid-js";
import MissingValue, {
	hasDisplayValue,
} from "@/components/MissingValue/MissingValue";
import Pill, { type PillSize, type PillVariant } from "@/components/Pill/Pill";

export type DetailsListVariant = "card" | "plain";
export type DetailsListPadding = "sm" | "md";
export type DetailsListLayout = "spread" | "columns";
export type DetailsListItemType = "text" | "pill";

export interface DetailsListItem {
	label: string;
	/** Blank values show a dash. Set show to false to omit the entire row. */
	value?: string | number | null | JSX.Element;
	/** @default "text" */
	type?: DetailsListItemType;
	/** @default "primary" */
	pillVariant?: PillVariant;
	pillSize?: PillSize;
	/** @default true */
	show?: boolean;
	/** Shows the value under the label at every screen size. */
	stacked?: boolean;
	/** Preserves line breaks in longer text. Long words always wrap. */
	wrap?: boolean;
}

export interface DetailsListProps {
	items: DetailsListItem[];
	/** @default "plain" */
	variant?: DetailsListVariant;
	/** Use `sm` for tighter rows and aligned columns in sidebars. @default "md" */
	padding?: DetailsListPadding;
	/**
	 * Use `columns` for a consistent left edge in sidebars and detail panels. Both layouts stack in very narrow spaces.
	 *
	 * @default "spread"
	 */
	layout?: DetailsListLayout;
	class?: string;
}

/**
 * Lists labels and values as text or pills, aligned at each row's end or in a separate column.
 *
 * @example
 * ```tsx
 * import { DetailsList } from "@lucidcms/admin/components";
 * import { useTranslation } from "@lucidcms/admin/hooks";
 *
 * const { t } = useTranslation();
 *
 * return (
 * 	<DetailsList
 * 		items={[
 * 			{ label: t("common.name"), value: redirect.name },
 * 			{ label: t("common.status"), value: redirect.status, type: "pill" },
 * 		]}
 * 	/>
 * );
 * ```
 */
const DetailsList: Component<DetailsListProps> = (props) => {
	// ----------------------------------------
	// Memos
	const columns = () => props.layout === "columns";
	const compact = () => props.padding === "sm";
	const rowLayout = () => {
		if (!columns()) {
			return "@min-[14rem]/details:grid-cols-[fit-content(45%)_minmax(0,1fr)] @min-[14rem]/details:items-center";
		}
		return compact()
			? "@min-[14rem]/details:grid-cols-[clamp(5.75rem,34%,16rem)_minmax(0,1fr)]"
			: "@min-[22rem]/details:grid-cols-[clamp(6rem,32%,16rem)_minmax(0,1fr)] @md/details:gap-x-5";
	};

	// ----------------------------------------
	// Render
	return (
		<dl
			data-details-list
			class={classNames(
				"@container/details w-full min-w-0 text-sm",
				(props.variant === "card" || (columns() && !compact())) &&
					"divide-y divide-line",
				props.variant === "card" && [
					"rounded-md border border-border bg-card",
					compact() ? "p-3" : "px-4 py-3",
				],
				props.class,
			)}
		>
			<For each={props.items}>
				{(item) => (
					<Show when={item.show !== false}>
						<div
							data-details-list-item
							class={classNames(
								"grid min-w-0 grid-cols-1 gap-x-3 gap-y-1 first:pt-0 last:pb-0 [overflow-wrap:anywhere]",
								columns() && !compact() ? "py-3" : "py-2",
								!item.stacked && rowLayout(),
							)}
						>
							<dt class="text-muted">{item.label}</dt>
							<dd
								class={classNames("min-w-0 text-pretty text-subtitle", {
									"@min-[14rem]/details:justify-self-end @min-[14rem]/details:text-end":
										!item.stacked && !columns(),
									"whitespace-pre-wrap": item.wrap,
								})}
							>
								<Show
									when={hasDisplayValue(item.value)}
									fallback={<MissingValue />}
								>
									<Show when={item.type === "pill"} fallback={item.value}>
										<Pill
											variant={item.pillVariant ?? "primary"}
											size={item.pillSize}
										>
											{item.value}
										</Pill>
									</Show>
								</Show>
							</dd>
						</div>
					</Show>
				)}
			</For>
		</dl>
	);
};

export default DetailsList;
