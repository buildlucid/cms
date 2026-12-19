import { TabsNav } from "./parts/TabsNav";
import { TabsRoot } from "./parts/TabsRoot";

export type { TabsNavItem, TabsNavProps } from "./parts/TabsNav";
export type { TabsIconItem, TabsItem, TabsRootProps } from "./parts/TabsRoot";
export type { TabsSize, TabsVariant } from "./tabsClasses";

/**
 * A row of tabs. `Tabs.Root` switches between views, and `Tabs.Nav` links
 * between pages and highlights the current one. Items can show an icon, and
 * `iconOnly` shows just the icons, named by tooltips.
 *
 * @example
 * ```tsx
 * import { Tabs } from "@lucidcms/admin/components";
 * import { useTranslation } from "@lucidcms/admin/hooks";
 *
 * const { t } = useTranslation();
 *
 * return (
 * 	<Tabs.Root
 * 		value={tab()}
 * 		onChange={setTab}
 * 		items={[
 * 			{ value: "general", label: t("settings.general") },
 * 			{ value: "social", label: t("settings.social") },
 * 		]}
 * 	/>
 * );
 * ```
 */
const Tabs = {
	Root: TabsRoot,
	Nav: TabsNav,
};

export default Tabs;
