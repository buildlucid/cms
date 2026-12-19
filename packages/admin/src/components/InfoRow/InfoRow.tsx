import type { JSX } from "@solidjs/web";
import classnames from "classnames";
import { type Component, children, Show } from "solid-js";

export interface InfoRowRootProps {
	title?: string;
	description?: string;
	/** Shows title and description skeletons, for loading fallbacks where the section isn't known yet. */
	loading?: boolean;
	/** Content under the description, such as the section's create action. */
	aside?: JSX.Element;
	class?: string;
	children?: JSX.Element;
}

export interface InfoRowContentProps {
	title?: string;
	description?: string;
	/** Vertical alignment of the actions. @default "top" */
	align?: "top" | "center";
	/** `none` lets content such as a table reach the card's edges, clipped to its rounded corners. @default "md" */
	padding?: "md" | "none";
	actions?: JSX.Element;
	class?: string;
	children?: JSX.Element;
}

/**
 * A settings section, with a title and description on the left and content
 * cards on the right.
 *
 * @example
 * ```tsx
 * import { Button, InfoRow } from "@lucidcms/admin/components";
 * import { useTranslation } from "@lucidcms/admin/hooks";
 *
 * const { t } = useTranslation();
 *
 * return (
 * 	<InfoRow.Root title={t("cache.title")} description={t("cache.description")}>
 * 		<InfoRow.Content
 * 			title={t("cache.clear.title")}
 * 			actions={<Button size="sm" onClick={clearCache}>{t("common.clear")}</Button>}
 * 		/>
 * 	</InfoRow.Root>
 * );
 * ```
 */
const InfoRowRoot: Component<InfoRowRootProps> = (props) => {
	// ----------------------------------------
	// Render
	return (
		<div
			data-info-row-root
			class={classnames(
				"@container/settings mb-6 flex w-full flex-wrap items-start gap-x-8 gap-y-3 last:mb-0",
				props.class,
			)}
		>
			<div class="w-full min-w-0 wrap-anywhere @3xl/settings:sticky @3xl/settings:top-[calc(var(--page-layout-sticky-top,0px)+--spacing(5))] @3xl/settings:w-[23%]">
				<Show
					when={!props.loading}
					fallback={
						<>
							<div class="text-sm mb-0.5">
								<span class="skeleton block w-32">&nbsp;</span>
							</div>
							<p class="text-sm">
								<span class="skeleton block w-full max-w-56">&nbsp;</span>
							</p>
						</>
					}
				>
					<Show when={props.title}>
						<h2 class="mb-1 text-sm font-medium text-title">{props.title}</h2>
					</Show>
					<Show when={props.description}>
						<p class="text-sm text-muted @3xl/settings:max-w-[34ch]">
							{props.description}
						</p>
					</Show>
					<Show when={props.aside}>
						{(aside) => (
							<div class="mt-4 flex flex-wrap items-center gap-2">
								{aside()}
							</div>
						)}
					</Show>
				</Show>
			</div>
			<div class="w-full min-w-0 space-y-3 @3xl/settings:flex-1">
				{props.children}
			</div>
		</div>
	);
};

const InfoRowContent: Component<InfoRowContentProps> = (props) => {
	// ----------------------------------------
	// State & Hooks
	// oxlint-disable-next-line lucid/comments -- reading children twice would create the content twice
	// resolved once, as reading `props.children` twice would create the content twice
	const content = children(() => props.children);
	const actions = children(() => props.actions);

	// ----------------------------------------
	// Render
	return (
		<div
			data-info-row-content
			class={classnames(
				"@container/setting-card min-w-0 rounded-lg border border-line bg-card",
				{
					"p-4 @xl/settings:px-5": props.padding !== "none",
					"overflow-hidden": props.padding === "none",
				},
				props.class,
			)}
		>
			<Show when={props.title || props.description || actions()}>
				<div
					class={classnames(
						"flex flex-col gap-3 @md/setting-card:flex-row @md/setting-card:justify-between",
						{
							"@md/setting-card:items-start": props.align !== "center",
							"@md/setting-card:items-center": props.align === "center",
						},
					)}
				>
					<div class="min-w-0 wrap-anywhere">
						<Show when={props.title}>
							<h3 class="text-sm font-medium text-title">{props.title}</h3>
						</Show>
						<Show when={props.description}>
							<p class="mt-0.5 max-w-2xl text-sm text-muted">
								{props.description}
							</p>
						</Show>
					</div>
					<Show when={actions()}>
						<div class="flex max-w-full shrink-0 flex-wrap items-center gap-2">
							{actions()}
						</div>
					</Show>
				</div>
			</Show>
			<Show when={content()}>
				<div class="mt-4 first:mt-0">{content()}</div>
			</Show>
		</div>
	);
};

export interface InfoRowItemProps {
	/** Leave out when the section's own title covers the row, such as a lone row of details. */
	title?: string;
	/** Shown after the title, such as a status pill. */
	badge?: JSX.Element;
	description?: string;
	actions?: JSX.Element;
	class?: string;
	/** Content below the title, such as a list of sign-in methods. */
	children?: JSX.Element;
}

/** A roomy row inside an `InfoRow.Content` with `padding="none"`, for cards made of divided rows. Wrap rows in a `<ul class="divide-y divide-line">`. */
const InfoRowItem: Component<InfoRowItemProps> = (props) => {
	// ----------------------------------------
	// State & Hooks
	// oxlint-disable-next-line lucid/comments -- reading children twice would create the content twice
	// resolved once, as reading `props.children` twice would create the content twice
	const content = children(() => props.children);
	const actions = children(() => props.actions);

	// ----------------------------------------
	// Render
	return (
		<li
			class={classnames(
				"px-4 py-3.5 @xl/settings:px-5 @xl/settings:py-4",
				props.class,
			)}
		>
			<Show when={props.title || props.description || actions()}>
				<div class="flex flex-col gap-3 @md/setting-card:flex-row @md/setting-card:items-center @md/setting-card:justify-between">
					<div class="min-w-0">
						<Show when={props.title}>
							<div class="flex items-center gap-1.5">
								<h3 class="min-w-0 text-sm font-medium text-title wrap-anywhere">
									{props.title}
								</h3>
								{props.badge}
							</div>
						</Show>
						<Show when={props.description}>
							<p class="mt-0.5 max-w-2xl text-sm text-muted wrap-anywhere">
								{props.description}
							</p>
						</Show>
					</div>
					<Show when={actions()}>
						<div class="flex max-w-full shrink-0 flex-wrap items-center gap-2">
							{actions()}
						</div>
					</Show>
				</div>
			</Show>
			<Show when={content()}>
				<div class="mt-4 first:mt-0">{content()}</div>
			</Show>
		</li>
	);
};

const InfoRow = {
	Root: InfoRowRoot,
	Content: InfoRowContent,
	Item: InfoRowItem,
};

export default InfoRow;
