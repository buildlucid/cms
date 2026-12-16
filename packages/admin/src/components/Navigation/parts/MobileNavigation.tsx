import { Dialog } from "@kobalte/core/dialog";
import { useLocation } from "@solidjs/router";
import { TbOutlineFolders, TbOutlineMenu2, TbOutlineX } from "solid-icons/tb";
import {
	type Component,
	createEffect,
	createMemo,
	createSignal,
	For,
	Show,
} from "solid-js";
import CollectionNavLink from "@/components/CollectionNavLink/CollectionNavLink";
import { navigationIcons } from "@/components/NavigationLink/NavigationLink";
import { preventDialogDismiss } from "@/hooks/useDialogFocus/useDialogFocus";
import { LayerContext } from "@/hooks/useLayer/useLayer";
import { usePageScrollPin } from "@/hooks/usePageScrollPin/usePageScrollPin";
import T from "@/translations";
import { isNavigationLinkActive } from "@/utils/navigation";
import type { NavigationData } from "../useNavigationData";
import { NavigationLogo } from "./NavigationLogo";
import { NavigationMenu } from "./NavigationMenu";
import { NavigationMenuContent } from "./NavigationMenuContent";
import { ReviewLinks } from "./ReviewLinks";
import { SiteLink } from "./SiteLink";

/** Quick destinations stay within reach while More opens the full sidebar. */
export const MobileNavigation: Component<{ navigation: NavigationData }> = (
	props,
) => {
	// ----------------------------------------
	// State & Hooks
	const location = useLocation();
	const [open, setOpen] = createSignal(false);
	const { groups, media, requests, pendingReviews, reviewLabel } =
		props.navigation;
	usePageScrollPin(open);

	// ----------------------------------------
	// Memos
	const collections = createMemo(() =>
		groups().flatMap((group) =>
			group.items.flatMap((item) =>
				item.kind === "collection" ? [item.collection] : [],
			),
		),
	);

	// ----------------------------------------
	// Functions
	const active = (href: string) =>
		isNavigationLinkActive(location.pathname, href);
	const close = () => {
		setOpen(false);
	};

	// ----------------------------------------
	// Effects
	createEffect(() => location.pathname, close, { defer: true });

	// ----------------------------------------
	// Render
	return (
		<Dialog open={open()} onOpenChange={setOpen}>
			<nav
				aria-label={T()("navigation.quick")}
				class="fixed inset-x-0 bottom-0 z-37 flex h-mobile-nav items-stretch gap-0.5 bg-sidebar px-1 pt-1 pb-[calc(--spacing(1)+env(safe-area-inset-bottom))]"
			>
				<a
					class="navigation-shortcut"
					href="/admin"
					aria-current={active("/admin") ? "page" : undefined}
				>
					<navigationIcons.home class="size-4" />
					<span>{T()("common.home")}</span>
				</a>
				<Show when={media()}>
					<a
						class="navigation-shortcut"
						href="/admin/media"
						aria-current={active("/admin/media") ? "page" : undefined}
					>
						<navigationIcons.media class="size-4" />
						<span>{T()("common.media")}</span>
					</a>
				</Show>
				<Show when={collections().length > 0}>
					<NavigationMenu
						mobile
						title={T()("common.collections")}
						icon={TbOutlineFolders}
						active={active("/admin/collections")}
					>
						<For each={collections()}>
							{(collection) => <CollectionNavLink collection={collection} />}
						</For>
					</NavigationMenu>
				</Show>
				<Show when={requests()}>
					<NavigationMenu
						mobile
						title={T()("routes.review.title")}
						icon={navigationIcons.review}
						active={active("/admin/review") || active("/admin/requests")}
						ariaLabel={reviewLabel(true)}
						count={pendingReviews()}
					>
						<ReviewLinks navigation={props.navigation} />
					</NavigationMenu>
				</Show>
				<Dialog.Trigger
					class="navigation-shortcut"
					aria-current={
						!active("/admin") &&
						!active("/admin/media") &&
						!active("/admin/collections") &&
						!active("/admin/review") &&
						!active("/admin/requests")
							? "true"
							: undefined
					}
				>
					<TbOutlineMenu2 class="size-4" />
					<span>{T()("navigation.more")}</span>
				</Dialog.Trigger>
			</nav>
			<Dialog.Portal>
				<Dialog.Overlay class="dialog-overlay z-40 bg-overlay" />
				<Dialog.Content
					onPointerDownOutside={preventDialogDismiss}
					onOpenAutoFocus={(event) => {
						const panel = event.currentTarget;
						if (!(panel instanceof HTMLElement)) return;
						const link =
							panel.querySelector<HTMLElement>("nav [aria-current=page]") ??
							panel.querySelector<HTMLElement>("nav a[href]");
						if (!link) return;
						event.preventDefault();
						link.focus({ preventScroll: true });
					}}
					aria-label={T()("navigation.main")}
					class="fixed inset-y-0 inset-s-0 z-50 flex w-[min(92vw,21.5rem)] flex-col border-e border-line bg-sidebar pb-[env(safe-area-inset-bottom)] shadow-overlay outline-none data-closed:invisible data-expanded:animate-slide-from-left-in rtl:data-expanded:animate-slide-from-right-in"
				>
					<LayerContext value={() => 50}>
						<div class="flex h-16 shrink-0 items-center gap-1 border-b border-line ps-6 pe-3">
							<NavigationLogo onNavigate={close} />
							<SiteLink />
							<Dialog.CloseButton
								class="flex size-10 items-center justify-center rounded-md text-muted hover:bg-background-hover hover:text-title focus-ring"
								aria-label={T()("common.close")}
							>
								<TbOutlineX class="size-4" />
							</Dialog.CloseButton>
						</div>
						<NavigationMenuContent
							navigation={props.navigation}
							onNavigate={close}
						/>
					</LayerContext>
				</Dialog.Content>
			</Dialog.Portal>
		</Dialog>
	);
};
