import type { Notification } from "@types";
import { type Component, For } from "solid-js";
import NotificationRow from "@/components/NotificationRow/NotificationRow";
import QueryBoundary from "@/components/QueryBoundary/QueryBoundary";
import SkeletonListItems from "@/components/SkeletonListItems/SkeletonListItems";
import StateNote from "@/components/StateNote/StateNote";
import useUpdateNotifications from "@/services/api/notifications/useUpdateMultiple";
import T from "@/translations";

/** Notification rows with their loading, error and empty states, for the bell and the Home widget. */
const NotificationList: Component<{
	notifications: Notification[] | undefined;
	loading: boolean;
	error: boolean;
	onRetry: () => void;
	/** How many rows to sketch while loading, such as the number shown last time. @default 3 */
	loadingCount?: number;
	/** @default "card" */
	surface?: "card" | "popover";
	onArchive: (_id: number) => void;
	onNavigate?: () => void;
}> = (props) => {
	// ----------------------------------------
	// Queries & Mutations
	const update = useUpdateNotifications();

	// ----------------------------------------
	// Render
	return (
		<QueryBoundary
			appearance="inline"
			loading={props.loading}
			loadingFallback={
				<ul>
					<SkeletonListItems lines={2} count={props.loadingCount} />
				</ul>
			}
			error={props.error}
			onRetry={props.onRetry}
			empty={props.notifications?.length === 0}
			emptyFallback={<StateNote>{T()("notifications.empty.note")}</StateNote>}
		>
			<ul class="flex flex-col">
				<For each={props.notifications}>
					{(notification) => (
						<NotificationRow
							notification={notification}
							surface={props.surface}
							onUpdate={update.action.mutate}
							onArchive={props.onArchive}
							onNavigate={props.onNavigate}
						/>
					)}
				</For>
			</ul>
		</QueryBoundary>
	);
};

export default NotificationList;
