import { type Component, createEffect, createMemo } from "solid-js";
import ArchiveNotificationModal from "@/components/ArchiveNotificationModal/ArchiveNotificationModal";
import HomeCard from "@/components/HomeCard/HomeCard";
import type { HomeWidgetSize } from "@/components/HomeWidgets/types";
import NotificationList from "@/components/NotificationList/NotificationList";
import useRowTarget from "@/hooks/useRowTarget/useRowTarget";
import useGetNotifications from "@/services/api/notifications/useGetMultiple";
import useGetNotificationSummary from "@/services/api/notifications/useGetSummary";
import T from "@/translations";
import homeMemory from "@/utils/home-memory";
import { getNotificationsListKey } from "@/utils/notifications";

const widgetKey = "lucid.notifications";

const NotificationsWidget: Component<{ size: HomeWidgetSize }> = () => {
	// ----------------------------------------
	// State & Hooks
	const rowTarget = useRowTarget({ triggers: { archive: false } });
	const loadingCount = homeMemory.rows(widgetKey);

	// ----------------------------------------
	// Queries & Mutations
	const summary = useGetNotificationSummary();
	const attention = useGetNotifications({
		queryParams: { filters: { status: () => "actionRequired" }, perPage: 5 },
		key: () => getNotificationsListKey(summary.data?.data),
		enabled: () => summary.data !== undefined,
	});
	const unread = useGetNotifications({
		queryParams: { filters: { status: () => "unread" }, perPage: 6 },
		key: () => getNotificationsListKey(summary.data?.data),
		enabled: () => summary.data !== undefined,
	});

	// ----------------------------------------
	// Memos
	const loading = createMemo(
		() => summary.isLoading || attention.isLoading || unread.isLoading,
	);
	const error = createMemo(
		() =>
			summary.isLoadingError ||
			attention.isLoadingError ||
			unread.isLoadingError,
	);
	const notifications = createMemo(() => {
		const open = attention.data?.data ?? [];
		const seen = new Set(open.map((notification) => notification.id));
		return [
			...open,
			...(unread.data?.data ?? []).filter(
				(notification) => !seen.has(notification.id),
			),
		].slice(0, 6);
	});

	// ----------------------------------------
	// Effects
	createEffect(
		() =>
			attention.isSuccess && unread.isSuccess
				? notifications().length
				: undefined,
		(count) => {
			if (count !== undefined) homeMemory.rememberRows(widgetKey, count);
		},
	);

	// ----------------------------------------
	// Render
	return (
		<HomeCard
			title={T()("notifications.title")}
			count={summary.data?.data.unread}
			href="/admin/notifications"
		>
			<NotificationList
				notifications={notifications()}
				loading={loading()}
				loadingCount={loadingCount}
				error={error()}
				onRetry={() => {
					if (summary.isLoadingError) void summary.refetch();
					if (attention.isLoadingError) void attention.refetch();
					if (unread.isLoadingError) void unread.refetch();
				}}
				onArchive={(id) => {
					rowTarget.setTargetId(id);
					rowTarget.setTrigger("archive", true);
				}}
			/>
			<ArchiveNotificationModal
				id={rowTarget.getTargetId}
				state={{
					open: rowTarget.getTriggers().archive,
					setOpen: (state) => rowTarget.setTrigger("archive", state),
				}}
			/>
		</HomeCard>
	);
};

export default NotificationsWidget;
