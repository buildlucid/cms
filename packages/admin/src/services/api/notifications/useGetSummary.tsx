import type { NotificationCounts, ResponseBody } from "@types";
import { useQuery } from "@/hooks/useQuery/useQuery";
import { queryKeys } from "@/services/query-keys";
import request from "@/utils/request";

/** Navigation polls once a minute. Other views share the same cached counts. */
const useGetSummary = (params?: {
	enabled?: () => boolean;
	poll?: boolean;
}) => {
	// -----------------------------
	// Query
	return useQuery(() => ({
		queryKey: queryKeys.notifications.summary(),
		queryFn: ({ signal }) =>
			request<ResponseBody<NotificationCounts>>({
				url: "/api/v1/notifications/summary",
				signal,
				displayErrorToast: false,
				method: "GET",
			}),
		refetchInterval: params?.poll ? 60_000 : false,
		staleTime: 60_000,
		refetchIntervalInBackground: false,
		get enabled() {
			return params?.enabled ? params.enabled() : true;
		},
	}));
};

export default useGetSummary;
