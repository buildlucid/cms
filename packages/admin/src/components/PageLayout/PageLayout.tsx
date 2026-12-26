import { dynamic, type JSX } from "@solidjs/web";
import classnames from "classnames";
import { TbOutlineArrowLeft } from "solid-icons/tb";
import { type Component, children, Show } from "solid-js";
import Link from "@/components/Link/Link";
import T from "@/translations";
import { PageLayoutCorners } from "./parts/PageLayoutCorners";

export interface PageLayoutRootProps {
	class?: string;
	children?: JSX.Element;
}

export interface PageLayoutHeaderProps {
	title?: string;
	/** Heading level when the layout is embedded in a larger page. @default 1 */
	level?: 1 | 2 | 3 | 4;
	/** Link to the parent level, shown before the title. */
	backHref?: string;
	/** Number of matching entries on a listing. */
	count?: number;
	description?: string;
	/** Shows a title placeholder and reserves space for a supplied description. */
	loading?: boolean;
	actions?: JSX.Element;
	/** Shown under the title, such as tabs or a toolbar. */
	children?: JSX.Element;
	class?: string;
}

export interface PageLayoutBodyProps {
	/** @default "none" */
	padding?: "none" | "sm" | "md";
	class?: string;
	children?: JSX.Element;
}

/**
 * The layout for a page, with a header and a body.
 *
 * @example
 * ```tsx
 * import { Button, PageLayout } from "@lucidcms/admin/components";
 * import { useTranslation } from "@lucidcms/admin/hooks";
 *
 * const { t } = useTranslation();
 *
 * return (
 * 	<PageLayout.Root>
 * 		<PageLayout.Header
 * 			title={t("redirects.title")}
 * 			description={t("redirects.description")}
 * 			actions={<Button size="sm" onClick={openCreate}>{t("common.create")}</Button>}
 * 		/>
 * 		<PageLayout.Body padding="md">
 * 			<RedirectsTable />
 * 		</PageLayout.Body>
 * 	</PageLayout.Root>
 * );
 * ```
 */
const PageLayoutRoot: Component<PageLayoutRootProps> = (props) => {
	// ----------------------------------------
	// Render
	return (
		<div
			data-page-layout-root
			class={classnames(
				"flex flex-col min-h-[calc(100dvh-var(--spacing-mobile-nav)-(--spacing(2)))] md:min-h-[calc(100dvh-(--spacing(8)))] md:mb-4 border-x border-line rounded-t-xl [--page-layout-sticky-top:calc(--spacing(2)+1px)] [--page-layout-sticky-bottom:calc(var(--spacing-mobile-nav)+1px)] md:[--page-layout-sticky-top:calc(--spacing(4)+1px)] md:[--page-layout-sticky-bottom:calc(--spacing(4)+1px)]",
				props.class,
			)}
		>
			<PageLayoutCorners position="top" />
			<div class="flex grow flex-col overflow-x-clip">{props.children}</div>
			<PageLayoutCorners position="bottom" />
		</div>
	);
};

const PageLayoutHeader: Component<PageLayoutHeaderProps> = (props) => {
	// ----------------------------------------
	// Memos
	const actions = children(() => props.actions);
	const Heading = dynamic(() => `h${props.level ?? 1}`);

	// ----------------------------------------
	// Render
	return (
		<div
			data-page-layout-header
			class={classnames(
				"@container/header rounded-t-xl border-b border-line bg-background",
				props.class,
			)}
		>
			<div class="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-y-4 rounded-t-xl p-4 md:px-6 md:pt-5 md:last:pb-5 @2xl/header:flex @2xl/header:gap-x-6 md:@2xl/header:items-center">
				<div
					class="flex min-w-0 items-start gap-2 @2xl/header:grow"
					aria-busy={props.loading ? "true" : undefined}
				>
					<Show when={props.backHref}>
						<Link
							href={props.backHref}
							variant="ghost"
							size="sm"
							shape="square"
							class="-ms-2 -mt-0.5 pointer-coarse:-mt-1"
							aria-label={T()("common.back")}
							noscroll
						>
							<TbOutlineArrowLeft size={16} class="rtl:-scale-x-100" />
						</Link>
					</Show>
					<div class="min-w-0 flex-1">
						<Show
							when={!props.loading}
							fallback={
								<>
									<div
										class="flex min-h-8 items-center text-lg"
										aria-hidden="true"
									>
										<span class="skeleton block w-full max-w-40">&nbsp;</span>
									</div>
									<Show when={props.description}>
										<p class="mt-0.5 text-sm" aria-hidden="true">
											<span class="skeleton block w-full max-w-80">&nbsp;</span>
										</p>
									</Show>
								</>
							}
						>
							<Show when={props.title}>
								<div class="flex items-center gap-2">
									<Heading class="min-w-0 text-lg font-semibold wrap-anywhere text-pretty">
										{props.title}
									</Heading>
									<Show when={props.count !== undefined}>
										<span class="shrink-0 rounded-md bg-soft px-1.5 py-0.5 text-xs font-medium tabular-nums text-body">
											{props.count}
										</span>
									</Show>
								</div>
							</Show>
							<Show when={props.description}>
								<p class="mt-0.5 max-w-prose text-sm text-pretty wrap-anywhere text-muted">
									{props.description}
								</p>
							</Show>
						</Show>
					</div>
				</div>
				<Show when={actions()}>
					<div class="page-header-actions">{actions()}</div>
				</Show>
			</div>
			{props.children}
		</div>
	);
};

const PageLayoutBody: Component<PageLayoutBodyProps> = (props) => {
	// ----------------------------------------
	// Render
	return (
		<div
			data-page-layout-body
			class={classnames(
				"flex grow flex-col justify-between bg-background first:rounded-t-xl",
				{
					"p-4": props.padding === "sm",
					"p-4 md:p-6": props.padding === "md",
				},
				props.class,
			)}
		>
			{props.children}
		</div>
	);
};

const PageLayout = {
	Root: PageLayoutRoot,
	Header: PageLayoutHeader,
	Body: PageLayoutBody,
};

export default PageLayout;
