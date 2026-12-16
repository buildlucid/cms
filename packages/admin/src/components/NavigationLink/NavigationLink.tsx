import { useLocation } from "@solidjs/router";
import { Dynamic, type JSX } from "@solidjs/web";
import type { IconTypes } from "solid-icons";
import {
	TbOutlineBell,
	TbOutlineBox,
	TbOutlineChartBar,
	TbOutlineCloudUpload,
	TbOutlineDeviceDesktop,
	TbOutlineGitPullRequest,
	TbOutlineCircleCheck,
	TbOutlineHistory,
	TbOutlineHome,
	TbOutlineLanguage,
	TbOutlineLogout,
	TbOutlineMail,
	TbOutlineMessages,
	TbOutlineNotebook,
	TbOutlinePackages,
	TbOutlinePhotoVideo,
	TbOutlineProgress,
	TbOutlinePuzzle,
	TbOutlineRepeat,
	TbOutlineReportMoney,
	TbOutlineSettings,
	TbOutlineUserShield,
	TbOutlineUsers,
	TbOutlineWand,
} from "solid-icons/tb";
import {
	type Component,
	createContext,
	createMemo,
	Show,
	useContext,
} from "solid-js";
import Menu from "@/components/Menu/Menu";
import { NavigationHint } from "@/components/Navigation/parts/NavigationHint";
import type { AdminNavigationIcon } from "@/extensions/types/navigation";
import { isNavigationLinkActive } from "@/utils/navigation";

export const navigationIcons = {
	home: TbOutlineHome,
	agent: TbOutlineWand,
	chat: TbOutlineMessages,
	history: TbOutlineHistory,
	routines: TbOutlineRepeat,
	memories: TbOutlineNotebook,
	"collection-multiple": TbOutlinePackages,
	"collection-single": TbOutlineBox,
	media: TbOutlinePhotoVideo,
	users: TbOutlineUsers,
	overview: TbOutlineReportMoney,
	usage: TbOutlineChartBar,
	roles: TbOutlineUserShield,
	email: TbOutlineMail,
	logout: TbOutlineLogout,
	queue: TbOutlineProgress,
	integrations: TbOutlineDeviceDesktop,
	settings: TbOutlineSettings,
	requests: TbOutlineGitPullRequest,
	review: TbOutlineCircleCheck,
	publishing: TbOutlineCloudUpload,
	extensions: TbOutlinePuzzle,
	notifications: TbOutlineBell,
	translations: TbOutlineLanguage,
} satisfies Record<AdminNavigationIcon | "review", IconTypes>;

export const InNavigationMenu = createContext(false);

/** Render a destination as a sidebar link or as an item in the enclosing menu. */
export const NavigationLink: Component<{
	title: string;
	href: string;
	exact?: boolean;
	icon: keyof typeof navigationIcons;
	badge?: JSX.Element;
	ariaLabel?: string;
	/** Forces the active state for links that own routes outside their href. */
	active?: boolean;
	permission?: boolean;
	compact?: boolean;
}> = (props) => {
	// ----------------------------------
	// State & Hooks
	const location = useLocation();
	const inMenu = useContext(InNavigationMenu);

	// ----------------------------------
	// Memos
	const active = createMemo(
		() =>
			props.active ||
			isNavigationLinkActive(location.pathname, props.href, props.exact),
	);

	// ----------------------------------
	// Render
	if (inMenu) {
		return (
			<Show when={props.permission !== false}>
				<Menu.Item
					href={props.href}
					current={active()}
					icon={
						<Dynamic
							component={navigationIcons[props.icon]}
							class="size-3.5 shrink-0"
						/>
					}
					end={props.badge}
					textValue={props.title}
				>
					<span aria-hidden={props.ariaLabel ? "true" : undefined}>
						{props.title}
					</span>
					<Show when={props.ariaLabel}>
						<span class="sr-only">{props.ariaLabel}</span>
					</Show>
				</Menu.Item>
			</Show>
		);
	}

	return (
		<Show when={props.permission !== false}>
			<li class="mb-0.5 last:mb-0">
				<NavigationHint label={props.compact ? props.title : undefined}>
					<a
						href={props.href}
						aria-current={active() ? "page" : undefined}
						aria-label={props.ariaLabel ?? props.title}
						class="group navigation-item"
					>
						<Dynamic
							component={navigationIcons[props.icon]}
							class={
								props.compact
									? "size-4"
									: "size-3.5 shrink-0 text-muted navigation-transition group-hover:text-current group-aria-[current=page]:text-current"
							}
						/>
						<Show when={!props.compact}>
							<span class="min-w-0 truncate">{props.title}</span>
						</Show>
						{props.badge}
					</a>
				</NavigationHint>
			</li>
		</Show>
	);
};
