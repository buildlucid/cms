import { dynamic, type JSX } from "@solidjs/web";
import classnames from "classnames";
import { type Component, Show } from "solid-js";

export interface HomeCardItemProps {
	title: string;
	/** A quieter line of detail below the title. */
	description?: string;
	/** A small visual before the text, such as an icon or a status dot. */
	icon?: JSX.Element;
	/** Shown at the end of the row, such as a time or status. */
	meta?: JSX.Element;
	/** Renders a link when set, or a button otherwise. */
	href?: string;
	onClick?: () => void;
	class?: string;
}

/**
 * A HomeCard list row with a title and optional description, leading visual and trailing detail.
 *
 * @example
 * ```tsx
 * import { HomeCardItem, DateText } from "@lucidcms/admin/components";
 * import { useTranslation } from "@lucidcms/admin/hooks";
 *
 * const { t } = useTranslation();
 *
 * return (
 * 	<HomeCardItem
 * 		title={report.title}
 * 		description={t("reports.item.description", { author: report.author })}
 * 		meta={<DateText date={report.createdAt} />}
 * 		href={adminHref(`reports/${report.id}`)}
 * 	/>
 * );
 * ```
 */
const HomeCardItem: Component<HomeCardItemProps> = (props) => {
	// ----------------------------------------
	// Memos
	const Item = dynamic(() => (props.href ? "a" : "button"));

	// ----------------------------------------
	// Render
	return (
		<Item
			data-home-card-item
			href={props.href}
			type={props.href ? undefined : "button"}
			onClick={props.onClick}
			class={classnames(
				"group flex min-h-11 w-full min-w-0 items-start gap-2.5 rounded-md px-2 py-2 text-start transition-colors hover:bg-row-hover focus-ring-inset",
				props.class,
			)}
		>
			<Show when={props.icon}>
				{(icon) => (
					<span class="flex h-[1lh] w-4 shrink-0 items-center justify-center text-sm text-icon transition-colors group-hover:text-title">
						{icon()}
					</span>
				)}
			</Show>
			<span class="flex min-w-0 flex-1 flex-col gap-0.5">
				<span class="line-clamp-2 text-sm font-medium wrap-anywhere text-title">
					{props.title}
				</span>
				<Show when={props.description}>
					<span class="truncate text-ui text-muted">{props.description}</span>
				</Show>
			</span>
			<Show when={props.meta}>
				{(meta) => (
					<span class="flex max-w-2/5 shrink-0 self-center items-center text-end text-xs tabular-nums text-muted">
						{meta()}
					</span>
				)}
			</Show>
		</Item>
	);
};

export default HomeCardItem;
