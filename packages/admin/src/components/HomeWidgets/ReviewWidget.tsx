import { type Component, createEffect, createMemo, For, Show } from "solid-js";
import HomeCard from "@/components/HomeCard/HomeCard";
import HomeCardItem from "@/components/HomeCardItem/HomeCardItem";
import type { HomeWidgetSize } from "@/components/HomeWidgets/types";
import QueryBoundary from "@/components/QueryBoundary/QueryBoundary";
import RequestQueues from "@/components/RequestQueues/RequestQueues";
import SkeletonListItems from "@/components/SkeletonListItems/SkeletonListItems";
import StatusIndicator from "@/components/StatusIndicator/StatusIndicator";
import useGetRequests from "@/services/api/requests/useGetMultiple";
import useGetRequestOverview from "@/services/api/requests/useGetOverview";
import T from "@/translations";
import dateHelpers from "@/utils/date-helpers";
import homeMemory from "@/utils/home-memory";
import { getRequestState, requestStates, requestTypes } from "@/utils/requests";
import { getRequestRoute } from "@/utils/route-helpers";

const widgetKey = "lucid.review";

/** Shows queue counts and open requests the user reviews or created. Hides the list when empty. */
const ReviewWidget: Component<{ size: HomeWidgetSize }> = () => {
	// ----------------------------------------
	// State & Hooks
	const loadingCount = homeMemory.rows(widgetKey) ?? 3;

	// ----------------------------------------
	// Queries
	const overview = useGetRequestOverview({
		queryParams: {},
		displayErrorToast: false,
	});
	const requests = useGetRequests({
		displayErrorToast: false,
		queryParams: {
			filters: {
				status: () => "open",
				involvesMe: () => "1",
			},
			perPage: 5,
		},
	});

	// ----------------------------------------
	// Memos
	const showRequests = createMemo(() =>
		requests.isLoading
			? loadingCount > 0
			: requests.isLoadingError || (requests.data?.data.length ?? 0) > 0,
	);

	// ----------------------------------------
	// Effects
	createEffect(
		() => (requests.isSuccess ? requests.data.data.length : undefined),
		(count) => {
			if (count !== undefined) homeMemory.rememberRows(widgetKey, count);
		},
	);

	// ----------------------------------------
	// Render
	return (
		<HomeCard
			title={T()("home.widget.review.label")}
			href="/admin/review"
			padding="md"
		>
			<QueryBoundary
				appearance="inline"
				error={overview.isLoadingError}
				onRetry={() => void overview.refetch()}
			>
				<RequestQueues
					overview={overview.data?.data}
					loading={overview.isLoading}
				/>
			</QueryBoundary>
			<Show when={showRequests()}>
				<div class="mt-4">
					<h3 class="mb-1 text-ui font-medium text-body">
						{T()("home.widget.review.mine")}
					</h3>
					<QueryBoundary
						appearance="inline"
						loading={requests.isLoading}
						loadingFallback={
							<ul>
								<SkeletonListItems count={loadingCount} lines={2} />
							</ul>
						}
						error={requests.isLoadingError}
						onRetry={() => void requests.refetch()}
					>
						<ul class="-mx-2 flex flex-col">
							<For each={requests.data?.data}>
								{(request) => (
									<li>
										<HomeCardItem
											href={getRequestRoute({ requestId: request.id })}
											title={request.title}
											description={requestTypes[request.type].label()}
											icon={
												<StatusIndicator
													variant={
														requestStates[getRequestState(request)].indicator
													}
													label={requestStates[
														getRequestState(request)
													].label()}
												/>
											}
											meta={dateHelpers.formatRelativeDate(request.updatedAt)}
										/>
									</li>
								)}
							</For>
						</ul>
					</QueryBoundary>
				</div>
			</Show>
		</HomeCard>
	);
};

export default ReviewWidget;
