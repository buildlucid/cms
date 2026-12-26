import classNames from "classnames";
import { TbOutlineLayoutSidebar } from "solid-icons/tb";
import { type Component, createMemo, createSignal, Show } from "solid-js";
import { getButtonClasses } from "@/components/Button/classes";
import { createMenuAim } from "@/components/Menu/menuAim";
import ThemeLogoIcon from "@/components/ThemeLogoIcon/ThemeLogoIcon";
import Tooltip from "@/components/Tooltip/Tooltip";
import navigationStore from "@/store/navigationStore/navigationStore";
import T from "@/translations";
import { MobileNavigation } from "./parts/MobileNavigation";
import { NavigationLogo } from "./parts/NavigationLogo";
import { HoveredMenu } from "./parts/NavigationMenu";
import { NavigationMenuContent } from "./parts/NavigationMenuContent";
import { SiteLink } from "./parts/SiteLink";
import { useNavigationData } from "./useNavigationData";

export const Navigation: Component<{ desktop: boolean; ready: boolean }> = (
	props,
) => {
	// ----------------------------------------
	// State & Hooks
	const navigation = useNavigationData();
	const [current, setCurrent] = createSignal<symbol>();
	const aim = createMenuAim();
	const { collapsed, previewing, toggle } = navigationStore;

	// ----------------------------------------
	// Memos
	const toggleLabel = createMemo(() =>
		T()(
			collapsed() ? "navigation.sidebar.expand" : "navigation.sidebar.collapse",
		),
	);

	// ----------------------------------------
	// Render
	return (
		<Show
			when={props.desktop}
			fallback={<MobileNavigation navigation={navigation} />}
		>
			<aside
				aria-label={T()("navigation.sidebar")}
				class="sticky top-0 z-40 flex h-dvh w-navigation flex-col bg-sidebar"
			>
				<div
					class={classNames(
						"flex h-16 shrink-0 items-center gap-1 pt-4",
						collapsed() ? "justify-center" : "ps-5.5 pe-3.5",
					)}
				>
					<Show when={!collapsed()}>
						<NavigationLogo />
						<SiteLink />
					</Show>
					<Show
						when={!previewing()}
						fallback={<ThemeLogoIcon class="size-5" alt="" />}
					>
						<Tooltip
							placement="bottom"
							content={toggleLabel()}
							aria-label={toggleLabel()}
							class={getButtonClasses({
								variant: "toolbar",
								size: "sm",
								shape: "square",
							})}
							aria-expanded={collapsed() ? "false" : "true"}
							onClick={toggle}
						>
							<TbOutlineLayoutSidebar class="size-3.5 rtl:-scale-x-100" />
						</Tooltip>
					</Show>
				</div>
				<Show
					when={props.ready && !navigation.collections.isLoading}
					fallback={
						<div class="flex flex-col gap-1 px-3.5 pt-2" aria-hidden="true">
							<span class="skeleton h-8" />
							<span class="skeleton h-8" />
							<span class="skeleton mt-3 h-8" />
							<span class="skeleton h-8" />
						</div>
					}
				>
					<HoveredMenu value={{ current, setCurrent, aim }}>
						<NavigationMenuContent
							navigation={navigation}
							compact={collapsed()}
						/>
					</HoveredMenu>
				</Show>
			</aside>
		</Show>
	);
};
