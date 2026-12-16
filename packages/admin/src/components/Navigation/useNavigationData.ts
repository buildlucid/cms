import { createMemo } from "solid-js";
import { routes as extensionRoutes } from "virtual:lucid-admin";
import constants from "@/constants";
import { Permissions } from "@/constants/permissions";
import useGetCollections from "@/services/api/collections/useGetAll";
import useGetNotificationSummary from "@/services/api/notifications/useGetSummary";
import userStore from "@/store/userStore/userStore";
import T from "@/translations";
import { canOpenSingle } from "@/utils/home-widgets";
import { canTakePartInRequests } from "@/utils/requests";
import { getNavigationGroups } from "./navigation-groups";
import { navigationCount } from "./parts/NavigationCount";

/** The sidebar, mobile shortcuts and drawer share the same visible destinations and counts. */
export const useNavigationData = () => {
	const collections = useGetCollections({
		queryParams: {},
		staleTime: constants.configStaleTime,
	});
	const summary = useGetNotificationSummary({ poll: true });
	const media = createMemo(
		() => userStore.get.hasPermission([Permissions.MediaRead]).all,
	);
	const requests = createMemo(() =>
		canTakePartInRequests(collections.data?.data ?? []),
	);
	const groups = createMemo(() =>
		getNavigationGroups({
			collections: (collections.data?.data ?? []).filter(
				(collection) =>
					collection.mode === "multiple" || canOpenSingle(collection),
			),
			routes: extensionRoutes.filter(
				(route) =>
					route.access === "public" ||
					!route.permission ||
					userStore.get.meetsRequirement(route.permission),
			),
			collectionsLabel: T()("common.collections"),
			extensionsLabel: T()("common.extensions"),
		}),
	);
	const pendingReviews = createMemo(
		() => summary.data?.data.pendingReviews ?? 0,
	);
	const reviewLabel = (title: string, compact?: boolean) =>
		pendingReviews() > 0
			? T()("navigation.review.pending", {
					title,
					count: pendingReviews(),
					displayCount: navigationCount(pendingReviews(), compact),
				})
			: title;
	return {
		collections,
		summary,
		media,
		requests,
		groups,
		pendingReviews,
		requestsLabel: () => reviewLabel(T()("requests.title")),
		reviewLabel: (compact?: boolean) =>
			reviewLabel(T()("routes.review.title"), compact),
	};
};

export type NavigationData = ReturnType<typeof useNavigationData>;
