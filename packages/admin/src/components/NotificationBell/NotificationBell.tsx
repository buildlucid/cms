import { Popover } from "@kobalte/core/popover";
import { useLocation } from "@solidjs/router";
import {
	TbOutlineBell,
	TbOutlineChecks,
	TbOutlineSettings,
} from "solid-icons/tb";
import {
	type Component,
	createEffect,
	createMemo,
	createSignal,
	Show,
} from "solid-js";
import ArchiveNotificationModal from "@/components/ArchiveNotificationModal/ArchiveNotificationModal";
import Button from "@/components/Button/Button";
import Link from "@/components/Link/Link";
import {
	NavigationCount,
	navigationCount,
} from "@/components/Navigation/parts/NavigationCount";
import { NavigationHint } from "@/components/Navigation/parts/NavigationHint";
import NotificationList from "@/components/NotificationList/NotificationList";
import ReadAllNotificationsModal from "@/components/ReadAllNotificationsModal/ReadAllNotificationsModal";
import ViewAllLink from "@/components/ViewAllLink/ViewAllLink";
import useRowTarget from "@/hooks/useRowTarget/useRowTarget";
import useGetNotifications from "@/services/api/notifications/useGetMultiple";
import type useGetNotificationSummary from "@/services/api/notifications/useGetSummary";
import T from "@/translations";
import { focusPanel } from "@/utils/focus-panel";
import { isNavigationLinkActive } from "@/utils/navigation";
import { getNotificationsListKey } from "@/utils/notifications";

const NotificationBell: Component<{
	compact?: boolean;
	summary: ReturnType<typeof useGetNotificationSummary>;
}> = (props) => {
	// ----------------------------------------
	// State & Hooks
	const location = useLocation();
	const [open, setOpen] = createSignal(false);
	const [readAllOpen, setReadAllOpen] = createSignal(false);
	const rowTarget = useRowTarget({ triggers: { archive: false } });

	// ----------------------------------------
	// Queries & Mutations
	const notifications = useGetNotifications({
		queryParams: {
			filters: { status: () => "inbox" },
			perPage: 8,
		},
		key: () => getNotificationsListKey(props.summary.data?.data),
		enabled: () => open() && props.summary.data !== undefined,
	});

	// ----------------------------------------
	// Memos
	const unread = createMemo(() => props.summary.data?.data.unread ?? 0);
	const label = createMemo(() =>
		unread() > 0
			? T()("notifications.bell.unread", {
					count: unread(),
					displayCount: navigationCount(unread(), props.compact),
				})
			: T()("notifications.title"),
	);
	const loading = createMemo(
		() => props.summary.isLoading || notifications.isLoading,
	);
	const error = createMemo(
		() => props.summary.isLoadingError || notifications.isLoadingError,
	);

	// ----------------------------------------
	// Effects
	createEffect(
		() => location.pathname,
		() => {
			setOpen(false);
		},
		{ defer: true },
	);

	// ----------------------------------------
	// Render
	return (
		<>
			<Popover
				open={open()}
				onOpenChange={setOpen}
				modal
				placement="bottom-start"
				gutter={8}
			>
				<NavigationHint label={props.compact ? label() : undefined}>
					<Popover.Trigger
						class="group navigation-item"
						aria-label={label()}
						aria-current={
							isNavigationLinkActive(location.pathname, "/admin/notifications")
								? "page"
								: undefined
						}
					>
						<span class="shrink-0 text-icon group-hover:text-current group-aria-[current=page]:text-current">
							<TbOutlineBell class={props.compact ? "size-4" : "size-3.5"} />
							<Show when={props.compact}>
								<NavigationCount count={unread()} unread floating />
							</Show>
						</span>
						<Show when={!props.compact}>
							<span class="truncate">{T()("notifications.title")}</span>
							<NavigationCount count={unread()} unread />
						</Show>
					</Popover.Trigger>
				</NavigationHint>
				<Popover.Portal>
					<Popover.Content
						//* capped to the space Kobalte measures, so only the list scrolls and the footer stays in view
						class="z-60 flex w-88 max-w-[calc(100vw-2rem)] max-h-(--kb-popper-content-available-height) flex-col floating-panel focus:outline-hidden"
						aria-label={T()("notifications.title")}
						onOpenAutoFocus={focusPanel}
					>
						<div class="max-h-96 min-h-0 overflow-y-auto scrollbar p-1">
							<NotificationList
								notifications={notifications.data?.data}
								loading={loading()}
								error={error()}
								onRetry={() => {
									if (props.summary.isLoadingError) {
										void props.summary.refetch();
									}
									if (notifications.isLoadingError) {
										void notifications.refetch();
									}
								}}
								surface="popover"
								onArchive={(id) => {
									setOpen(false);
									rowTarget.setTargetId(id);
									rowTarget.setTrigger("archive", true);
								}}
								onNavigate={() => setOpen(false)}
							/>
						</div>
						<footer class="flex shrink-0 items-center justify-between gap-3 border-t border-border px-3 py-2">
							<ViewAllLink
								href="/admin/notifications"
								label={T()("notifications.view.all")}
							/>
							<div class="flex items-center gap-0.5">
								<Show when={unread() > 0}>
									<Button
										size="xs"
										shape="square"
										variant="ghost"
										onClick={() => {
											setOpen(false);
											setReadAllOpen(true);
										}}
										aria-label={T()("notifications.mark.all.read")}
										tooltip={T()("notifications.mark.all.read")}
									>
										<TbOutlineChecks class="size-3" />
									</Button>
								</Show>
								<Link
									href="/admin/account"
									variant="ghost"
									size="xs"
									shape="square"
									tooltip={T()("notifications.preferences.link")}
								>
									<TbOutlineSettings class="size-3" />
								</Link>
							</div>
						</footer>
					</Popover.Content>
				</Popover.Portal>
			</Popover>
			<ArchiveNotificationModal
				id={rowTarget.getTargetId}
				state={{
					open: rowTarget.getTriggers().archive,
					setOpen: (state) => rowTarget.setTrigger("archive", state),
				}}
			/>
			<ReadAllNotificationsModal
				state={{ open: readAllOpen(), setOpen: setReadAllOpen }}
			/>
		</>
	);
};

export default NotificationBell;
