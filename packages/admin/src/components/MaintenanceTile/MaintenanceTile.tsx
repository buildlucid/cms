import { dynamic, type JSX } from "@solidjs/web";
import type { IconTypes } from "solid-icons";
import {
	TbOutlineBolt,
	TbOutlineDatabase,
	TbOutlineFile,
	TbOutlineMail,
	TbOutlinePhoto,
	TbOutlineRefresh,
	TbOutlineSearch,
	TbOutlineShare,
	TbOutlineSitemap,
	TbOutlineTool,
	TbOutlineTrash,
	TbOutlineWorld,
} from "solid-icons/tb";
import { type Component, Show } from "solid-js";
import RowIcon from "@/components/RowIcon/RowIcon";

/** Icons a maintenance tile can show. */
export type MaintenanceIcon =
	| "tool"
	| "refresh"
	| "trash"
	| "database"
	| "cache"
	| "image"
	| "share"
	| "search"
	| "sitemap"
	| "world"
	| "file"
	| "mail";

const icons = {
	tool: TbOutlineTool,
	refresh: TbOutlineRefresh,
	trash: TbOutlineTrash,
	database: TbOutlineDatabase,
	cache: TbOutlineBolt,
	image: TbOutlinePhoto,
	share: TbOutlineShare,
	search: TbOutlineSearch,
	sitemap: TbOutlineSitemap,
	world: TbOutlineWorld,
	file: TbOutlineFile,
	mail: TbOutlineMail,
} satisfies Record<MaintenanceIcon, IconTypes>;

export interface MaintenanceTileProps {
	icon: MaintenanceIcon;
	title: string;
	description: string;
	/** A short fact about what the action affects, such as how many items it clears. */
	status?: JSX.Element;
	/** Usually a small outline button that opens a confirm modal. Use `danger-outline` when the action can't be undone. */
	action: JSX.Element;
}

/**
 * A maintenance action on System → Operations: an icon, what the action does, and its button.
 * Plugins render one from a `maintenance.action` slot component.
 *
 * @example
 * ```tsx
 * import { Button, MaintenanceTile } from "@lucidcms/admin/components";
 * import { useTranslation } from "@lucidcms/admin/hooks";
 *
 * const { t } = useTranslation();
 *
 * return (
 * 	<MaintenanceTile
 * 		icon="search"
 * 		title={t("plugin.search.rebuild.title")}
 * 		description={t("plugin.search.rebuild.description")}
 * 		action={<Button size="sm" onClick={rebuild}>{t("plugin.search.rebuild.action")}</Button>}
 * 	/>
 * );
 * ```
 */
const MaintenanceTile: Component<MaintenanceTileProps> = (props) => {
	// ----------------------------------------
	// Memos
	const Icon = dynamic(() => icons[props.icon]);

	// ----------------------------------------
	// Render
	return (
		<article class="flex flex-col min-w-0 rounded-lg border border-line bg-card p-4">
			<RowIcon>
				<Icon class="size-4" />
			</RowIcon>
			<h4 class="mt-4 text-sm font-medium">{props.title}</h4>
			<p class="mt-1 grow text-sm text-muted">{props.description}</p>
			<div class="mt-4 flex flex-wrap items-center justify-end gap-3 border-t border-line pt-3">
				<Show when={props.status}>
					{(status) => (
						<span class="me-auto min-w-0 truncate text-xs text-muted">
							{status()}
						</span>
					)}
				</Show>
				{props.action}
			</div>
		</article>
	);
};

export default MaintenanceTile;
