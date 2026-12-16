import type { JSX } from "@solidjs/web";
import classnames from "classnames";
import { TbOutlineChevronRight } from "solid-icons/tb";
import { type Component, createUniqueId, Show } from "solid-js";
import Tooltip from "@/components/Tooltip/Tooltip";
import T from "@/translations";

export interface HomeCardProps {
	title: string;
	description?: string;
	/** Shown as a badge beside the title when above zero. */
	count?: number;
	/** Makes the title a link to the full page behind the card. */
	href?: string;
	/** Replaces the "View all" hint shown when hovering the title link. */
	linkLabel?: string;
	/** Shown at the end of the header. */
	actions?: JSX.Element;
	/** Shown under the content, divided from it. */
	footer?: JSX.Element;
	/** @default "sm" */
	padding?: "none" | "sm" | "md";
	class?: string;
	children?: JSX.Element;
}

/**
 * A Home overview card that fills its grid cell. Its title links to the full page when `href` is set.
 *
 * @example
 * ```tsx
 * import { HomeCard, HomeCardItem } from "@lucidcms/admin/components";
 * import { useTranslation } from "@lucidcms/admin/hooks";
 *
 * const { t } = useTranslation();
 *
 * return (
 * 	<HomeCard title={t("reports.title")} href={adminHref("reports")}>
 * 		<ul>
 * 			<li>
 * 				<HomeCardItem title={t("reports.weekly")} href={adminHref("reports/weekly")} />
 * 			</li>
 * 		</ul>
 * 	</HomeCard>
 * );
 * ```
 */
const HomeCard: Component<HomeCardProps> = (props) => {
	// ----------------------------------------
	// State & Hooks
	const titleId = createUniqueId();

	// ----------------------------------------
	// Render
	return (
		<section
			data-home-card
			aria-labelledby={titleId}
			class={classnames(
				"flex h-full min-w-0 flex-col overflow-hidden rounded-lg border border-line bg-card",
				props.class,
			)}
		>
			{/* the title's line adds room of its own, so the top inset is less than the side one to look the same */}
			<header class="flex items-center justify-between gap-3 px-4 pt-3 pb-2">
				<div class="flex min-w-0 items-center gap-2">
					<h2
						id={titleId}
						class="flex min-h-7 min-w-0 items-center text-sm font-semibold wrap-anywhere text-title pointer-coarse:min-h-9"
					>
						<Show when={props.href} fallback={props.title}>
							{(href) => (
								<Tooltip
									as="a"
									href={href()}
									content={props.linkLabel ?? T()("common.view.all")}
									class="group/title inline-flex min-h-7 max-w-full items-center gap-1 rounded-sm font-semibold text-title focus-ring pointer-coarse:min-h-9"
								>
									<span class="min-w-0">{props.title}</span>
									<TbOutlineChevronRight
										size={12}
										aria-hidden="true"
										class="shrink-0 text-muted motion-safe:transition-[translate,color] motion-safe:group-hover/title:translate-x-0.5 group-hover/title:text-title rtl:rotate-180 motion-safe:rtl:group-hover/title:-translate-x-0.5"
									/>
								</Tooltip>
							)}
						</Show>
					</h2>
					<Show when={(props.count ?? 0) > 0}>
						<span class="shrink-0 rounded-md bg-soft px-1.5 py-0.5 text-xs font-medium tabular-nums text-body">
							{props.count}
						</span>
					</Show>
				</div>
				<Show when={props.actions}>
					{(actions) => (
						<div class="flex shrink-0 items-center gap-2">{actions()}</div>
					)}
				</Show>
			</header>
			<Show when={props.description}>
				<p class="-mt-1 px-4 pb-3 text-ui text-muted">{props.description}</p>
			</Show>
			<div
				class={classnames("flex grow flex-col", {
					"px-2 pb-2": (props.padding ?? "sm") === "sm",
					"px-4 pt-1 pb-4": props.padding === "md",
				})}
			>
				{props.children}
			</div>
			<Show when={props.footer}>
				{(footer) => (
					<div class="border-t border-line px-4 py-2.5">{footer()}</div>
				)}
			</Show>
		</section>
	);
};

export default HomeCard;
