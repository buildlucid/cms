import type { ConnectionStatus, ResponseBody } from "@types";
import { type Accessor, createMemo } from "solid-js";
import { useQuery } from "@/hooks/useQuery/useQuery";
import { queryKeys } from "@/services/query-keys";
import type { QueryHook } from "@/types/utils";
import request from "@/utils/request";
import serviceHelpers from "@/utils/service-helpers";

interface QueryParams {
	queryString?: Accessor<string>;
}

const CONNECTION_STATUS_REFRESH_MS = 5 * 60 * 1000;

const useGetStatus = (params: QueryHook<QueryParams>) => {
	const queryParams = createMemo(() =>
		serviceHelpers.getQueryParams<QueryParams>(params.queryParams),
	);
	const queryKey = createMemo(() => serviceHelpers.getQueryKey(queryParams()));

	return useQuery(() => ({
		queryKey: [...queryKeys.connection.status(), queryKey(), params.key?.()],
		queryFn: () =>
			request<ResponseBody<ConnectionStatus>>({
				url: "/api/v1/connection/status",
				query: queryParams(),
				method: "GET",
				displayErrorToast: false,
			}),
		staleTime: CONNECTION_STATUS_REFRESH_MS,
		refetchInterval: CONNECTION_STATUS_REFRESH_MS,
		get enabled() {
			return params.enabled ? params.enabled() : true;
		},
	}));
};

export default useGetStatus;
