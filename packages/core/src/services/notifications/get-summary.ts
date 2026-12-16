import formatter from "../../libs/formatters/index.js";
import { getPermittedCollectionKeys } from "../../libs/permission/readable-collections.js";
import {
	NotificationsRepository,
	RequestsRepository,
} from "../../libs/repositories/index.js";
import type { LucidUser } from "../../types/hono.js";
import type { NotificationCounts } from "../../types/response.js";
import type { ServiceFn } from "../../utils/services/types.js";

/** Refreshes both navigation counts without loading the inbox or request list. */
const getSummary: ServiceFn<[{ user: LucidUser }], NotificationCounts> = async (
	context,
	data,
) => {
	const Notifications = new NotificationsRepository(context.db);
	const Requests = new RequestsRepository(context.db);

	const [summaryRes, reviewsRes] = await Promise.all([
		Notifications.selectSummaryForUser({ userId: data.user.id }),
		Requests.selectPendingReviewCount({
			userId: data.user.id,
			collectionKeys: data.user.superAdmin
				? null
				: getPermittedCollectionKeys(context.config, {
						superAdmin: data.user.superAdmin,
						permissions: data.user.permissions ?? [],
					}),
		}),
	]);
	if (summaryRes.error) return summaryRes;
	if (reviewsRes.error) return reviewsRes;

	return {
		error: undefined,
		data: {
			unread: formatter.parseCount(summaryRes.data?.unread ?? 0),
			pendingReviews: formatter.parseCount(reviewsRes.data?.count),
			actionRequired: formatter.parseCount(
				summaryRes.data?.action_required ?? 0,
			),
			latestUpdatedAt: formatter.formatDate(summaryRes.data?.latest_updated_at),
		},
	};
};

export default getSummary;
