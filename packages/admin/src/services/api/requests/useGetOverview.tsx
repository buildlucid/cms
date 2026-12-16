import type { RequestOverview, ResponseBody } from "@types";
import { useQuery } from "@/hooks/useQuery/useQuery";
import { queryKeys } from "@/services/query-keys";
import type { QueryHook } from "@/types/utils";
import request, { type RequestParams } from "@/utils/request";

const useGetOverview = (
	params: QueryHook<Record<string, never>> &
		Pick<RequestParams, "displayErrorToast">,
) => {
	// -----------------------------
	// Query
	return useQuery(() => ({
		queryKey: [...queryKeys.requests.overview(), params.key?.()],
		queryFn: () =>
			request<ResponseBody<RequestOverview>>({
				url: "/api/v1/requests/overview",
				method: "GET",
				displayErrorToast: params.displayErrorToast,
			}),
		get enabled() {
			return params.enabled ? params.enabled() : true;
		},
	}));
};

export default useGetOverview;
