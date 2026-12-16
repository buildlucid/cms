import { useLocation } from "@solidjs/router";
import type { Permission } from "@types";
import classNames from "classnames";
import { TbOutlineAlertCircle, TbOutlineFolders } from "solid-icons/tb";
import {
	type Component,
	createEffect,
	createMemo,
	For,
	Match,
	Show,
	Switch,
} from "solid-js";
import CollectionNavLink, {
	getCollectionNavigationHref,
} from "@/components/CollectionNavLink/CollectionNavLink";
import {
	NavigationLink,
	navigationIcons,
} from "@/components/NavigationLink/NavigationLink";
import NotificationBell from "@/components/NotificationBell/NotificationBell";
import { Permissions } from "@/constants/permissions";
import useLogout from "@/services/api/auth/useLogout";
import siteStore from "@/store/siteStore/siteStore";
import userStore from "@/store/userStore/userStore";
import T from "@/translations";
import { getAgentAccess } from "@/utils/agent-access";
import { aiUsageHref } from "@/utils/ai-usage";
import { canViewDeploys } from "@/utils/deploys";
import helpers from "@/utils/helpers";
import { getHomeView } from "@/utils/home-view";
import { isModifiedClick, isNavigationLinkActive } from "@/utils/navigation";
import type { NavigationGroup } from "../navigation-groups";
import type { NavigationData } from "../useNavigationData";
import { AgentPanelToggle } from "./AgentPanelToggle";
import NavigationAccountMenu from "./NavigationAccountMenu";
import { NavigationBugReport } from "./NavigationBugReport";
import { NavigationHint } from "./NavigationHint";
import { NavigationSection } from "./NavigationSection";
import { NavigationVersion } from "./NavigationVersion";
import { ReviewLinks } from "./ReviewLinks";
import { SiteLink } from "./SiteLink";

/**
 * The scrollable link list and pinned account footer shared by the desktop
 * sidebar and the mobile drawer. Visibility follows the user's permissions.
 */
export const NavigationMenuContent: Component<{
	navigation: NavigationData;
	compact?: boolean;
	onNavigate?: () => void;
}> = (props) => {
	// ----------------------------------
	// State & Hooks
	const location = useLocation();
	let nav: HTMLElement | undefined;
	const logout = useLogout();
	const {
		collections,
		groups,
		media,
		requests,
		reviewLabel,
		pendingReviews,
		summary,
	} = props.navigation;

	// ----------------------------------
	// Functions
	const can = (permission: Permission) =>
		userStore.get.hasPermission([permission]).all;
	const isActive = (href: string) =>
		isNavigationLinkActive(location.pathname, href);
	const getGroupName = (group: NavigationGroup) =>
		group.label ? helpers.getLocaleValue({ value: group.label }) : "";

	// ----------------------------------
	// Memos
	const permissions = createMemo(() => {
		const settings = can(Permissions.SettingsRead);

		return {
			emails: can(Permissions.EmailsRead),
			users: can(Permissions.UsersRead),
			roles: can(Permissions.RolesRead),
			jobs: can(Permissions.JobsRead),
			deploys: canViewDeploys(),
			systemDiagnostics: settings,
			integrations:
				can(Permissions.IntegrationsRead) || can(Permissions.ConnectionUpdate),
			aiUsage: settings && siteStore.get.hasAnyAiFeatureEnabled(),
			translations:
				settings && siteStore.get.isAiFeatureEnabled("contentTranslation"),
			agent:
				getAgentAccess().all.length > 0 || getAgentAccess().manageAllRoutines,
		};
	});
	//* an open chat belongs to Chat, not History
	const chatActive = createMemo(() => isActive("/admin/agent/chats"));

	// ----------------------------------
	// Effects
	//* Reveal a deep link without scrolling the page behind the menu.
	createEffect(
		() => [location.pathname, groups(), props.compact] as const,
		() => {
			const frame = requestAnimationFrame(() => {
				const current = nav?.querySelector("[aria-current]");
				if (!nav || !current) return;
				const bounds = nav.getBoundingClientRect();
				const item = current.getBoundingClientRect();
				if (item.bottom > bounds.bottom - 20) {
					nav.scrollTop += item.bottom - bounds.bottom + 20;
				} else if (item.top < bounds.top + 8) {
					nav.scrollTop -= bounds.top - item.top + 8;
				}
			});
			return () => cancelAnimationFrame(frame);
		},
	);

	// ----------------------------------
	// Render
	return (
		<div
			class="flex min-h-0 flex-1 flex-col"
			data-navigation-compact={props.compact ? "" : undefined}
		>
			<div class="relative flex min-h-0 flex-1 flex-col">
				{/* oxlint-disable-next-line jsx-a11y/click-events-have-key-events -- listens for link activation by mouse or keyboard, including a link to the current page */}
				<nav
					ref={nav}
					aria-label={T()("navigation.main")}
					class={classNames(
						"min-h-0 flex-1 overflow-y-auto overscroll-contain scrollbar pt-2 pb-5",
						props.compact
							? "grid auto-rows-max content-start gap-0.5 px-2.5"
							: "px-3.5",
					)}
					onClick={(event) => {
						if (
							event.target instanceof Element &&
							event.target.closest("a[href]") &&
							!isModifiedClick(event)
						) {
							props.onNavigate?.();
						}
					}}
				>
					<ul>
						<NavigationLink
							href="/admin"
							icon="home"
							compact={props.compact}
							title={T()("common.home")}
						/>
						<li class="mb-0.5 last:mb-0">
							<NotificationBell compact={props.compact} summary={summary} />
						</li>
						<AgentPanelToggle
							compact={props.compact}
							onNavigate={props.onNavigate}
						/>
					</ul>
					<Show when={media() || permissions().emails}>
						<hr
							class={classNames(
								"mx-2.5 border-line",
								props.compact ? "my-2.5" : "my-3",
							)}
						/>
						<ul data-navigation-single>
							<NavigationLink
								href="/admin/media"
								icon="media"
								compact={props.compact}
								title={T()("media.library.title")}
								permission={media()}
							/>
							<NavigationLink
								href="/admin/emails"
								icon="email"
								compact={props.compact}
								title={T()("email.activity")}
								permission={permissions().emails}
							/>
						</ul>
					</Show>

					<Show when={permissions().agent}>
						<NavigationSection
							id="lucid:agent"
							compact={props.compact}
							icon={navigationIcons.chat}
							defaultOpen={false}
							title={T()("routes.agent.title")}
							active={isActive("/admin/agent")}
						>
							<Show
								when={
									getHomeView() !== "ask" && getAgentAccess().chat.length > 0
								}
							>
								<NavigationLink
									href="/admin/agent"
									exact={true}
									active={chatActive()}
									icon="chat"
									title={T()("routes.agent.chat")}
								/>
							</Show>
							<NavigationLink
								href="/admin/agent/history"
								icon="history"
								title={T()("routes.agent.history")}
								permission={getAgentAccess().all.length > 0}
							/>
							<NavigationLink
								href="/admin/agent/routines"
								permission={
									getAgentAccess().ownRoutines.length > 0 ||
									getAgentAccess().codeRoutines.length > 0 ||
									getAgentAccess().manageAllRoutines
								}
								icon="routines"
								title={T()("routes.agent.routines")}
							/>
							<NavigationLink
								href="/admin/agent/memories"
								permission={
									getAgentAccess().chat.length > 0 &&
									(siteStore.get.ai.memory.personal ||
										siteStore.get.ai.memory.shared)
								}
								icon="memories"
								title={T()("routes.agent.memories")}
							/>
						</NavigationSection>
					</Show>

					<Show when={requests()}>
						<NavigationSection
							id="lucid:review"
							compact={props.compact}
							icon={navigationIcons.review}
							count={pendingReviews()}
							ariaLabel={reviewLabel(props.compact)}
							title={T()("routes.review.title")}
							active={isActive("/admin/review") || isActive("/admin/requests")}
						>
							<ReviewLinks navigation={props.navigation} />
						</NavigationSection>
					</Show>

					<Show when={collections.isLoading || collections.isError}>
						<ul class="mt-3.5" aria-label={T()("common.collections")}>
							<Switch>
								<Match when={collections.isLoading}>
									<li class="skeleton block h-8.5 w-full mb-0.5" />
									<li class="skeleton block h-8.5 w-full mb-0.5" />
									<li class="skeleton block h-8.5 w-full" />
								</Match>
								<Match when={collections.isError}>
									<li>
										<Show
											when={props.compact}
											fallback={
												<p class="rounded-md bg-background p-2 text-center text-xs">
													{T()("errors.collections.load.failed")}
												</p>
											}
										>
											<NavigationHint
												label={T()("errors.collections.load.failed")}
											>
												<span class="flex h-10 items-center justify-center text-danger">
													<TbOutlineAlertCircle class="size-4" />
													<span class="sr-only">
														{T()("errors.collections.load.failed")}
													</span>
												</span>
											</NavigationHint>
										</Show>
									</li>
								</Match>
							</Switch>
						</ul>
					</Show>

					{/* Collection and extension groups */}
					<For each={groups()}>
						{(group) => (
							<NavigationSection
								id={group.key}
								compact={props.compact}
								icon={
									group.items[0]?.kind === "route"
										? navigationIcons[
												group.items[0].navigation.icon ?? "extensions"
											]
										: TbOutlineFolders
								}
								title={getGroupName(group) || group.key}
								capitalize={!getGroupName(group)}
								keepTitle={true}
								active={group.items.some((item) =>
									isActive(
										item.kind === "collection"
											? getCollectionNavigationHref(item.collection)
											: item.path,
									),
								)}
							>
								<For each={group.items}>
									{(item) =>
										item.kind === "collection" ? (
											<CollectionNavLink collection={item.collection} />
										) : (
											<NavigationLink
												href={item.path}
												icon={item.navigation.icon ?? "extensions"}
												title={helpers.getLocaleValue({
													value: item.navigation.label,
												})}
											/>
										)
									}
								</For>
							</NavigationSection>
						)}
					</For>

					<Show when={permissions().users || permissions().roles}>
						<NavigationSection
							id="lucid:access"
							compact={props.compact}
							icon={navigationIcons.roles}
							defaultOpen={false}
							title={T()("permissions.groups.access.and")}
							active={isActive("/admin/users") || isActive("/admin/roles")}
						>
							<NavigationLink
								href="/admin/users"
								icon="users"
								title={T()("users.accounts")}
								permission={permissions().users}
							/>
							<NavigationLink
								href="/admin/roles"
								icon="roles"
								title={T()("roles.management")}
								permission={permissions().roles}
							/>
						</NavigationSection>
					</Show>

					<Show
						when={
							permissions().systemDiagnostics ||
							permissions().integrations ||
							permissions().deploys ||
							permissions().jobs ||
							permissions().aiUsage
						}
					>
						<NavigationSection
							id="lucid:system"
							compact={props.compact}
							icon={navigationIcons.settings}
							defaultOpen={false}
							title={T()("common.system")}
							active={isActive("/admin/system")}
						>
							<NavigationLink
								href="/admin/system/operations"
								icon="settings"
								title={T()("common.operations")}
								permission={permissions().systemDiagnostics}
							/>
							<NavigationLink
								href="/admin/system/notifications"
								icon="notifications"
								title={T()("notifications.title")}
								permission={permissions().systemDiagnostics}
							/>
							<NavigationLink
								href="/admin/system/translations"
								icon="translations"
								title={T()("routes.system.translations.title")}
								permission={permissions().translations}
							/>
							<NavigationLink
								href="/admin/system/integrations"
								icon="integrations"
								title={T()("routes.system.integrations.title")}
								permission={permissions().integrations}
							/>
							<NavigationLink
								href={aiUsageHref}
								icon="usage"
								title={T()("common.ai.usage")}
								permission={permissions().aiUsage}
							/>
							<NavigationLink
								href="/admin/system/deploys"
								icon="publishing"
								title={T()("routes.system.deploys.title")}
								permission={permissions().deploys}
							/>
							<NavigationLink
								href="/admin/system/jobs"
								icon="queue"
								title={T()("routes.system.jobs.title")}
								permission={permissions().jobs}
							/>
							<NavigationLink
								href="/admin/system/diagnostics"
								icon="overview"
								title={T()("common.diagnostics")}
								permission={permissions().systemDiagnostics}
							/>
						</NavigationSection>
					</Show>
				</nav>
				{/* Fades links into the pinned logo and account areas as they scroll */}
				<div
					aria-hidden="true"
					class="pointer-events-none absolute inset-x-0 -top-px h-2 bg-linear-to-b from-sidebar to-transparent"
				/>
				<div
					aria-hidden="true"
					class="pointer-events-none absolute inset-x-0 -bottom-px h-3.5 bg-linear-to-t from-sidebar to-transparent"
				/>
			</div>

			<div
				class={classNames(
					"shrink-0 border-t border-line py-2 md:pb-4",
					props.compact ? "mx-2.5" : "mx-3.5",
				)}
			>
				<Show when={props.compact}>
					<SiteLink compact />
				</Show>
				<Show when={userStore.get.user}>
					{(user) => (
						<NavigationAccountMenu
							compact={props.compact}
							user={user()}
							logoutPending={logout.action.isPending}
							onLogout={() => logout.action.mutate({})}
							onNavigate={props.onNavigate}
						/>
					)}
				</Show>
				<Show when={!props.compact}>
					<div
						class={classNames("mt-0.5 flex items-center", {
							"justify-between ps-2 pe-1.25": permissions().systemDiagnostics,
							"justify-center": !permissions().systemDiagnostics,
						})}
					>
						<NavigationVersion
							checkUpdates={permissions().systemDiagnostics}
							onNavigate={props.onNavigate}
						/>
						<Show when={permissions().systemDiagnostics}>
							<NavigationBugReport />
						</Show>
					</div>
				</Show>
			</div>
		</div>
	);
};
