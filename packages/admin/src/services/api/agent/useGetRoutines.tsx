import type { AgentRoutine, ResponseBody } from "@types";
import { type Accessor, createMemo } from "solid-js";
import { useQuery } from "@/hooks/useQuery/useQuery";
import { keepPreviousRows } from "@/services/queries/keep-previous-rows";
import { queryKeys } from "@/services/query-keys";
import type { QueryHook } from "@/types/utils";
import request from "@/utils/request";
import serviceHelpers from "@/utils/service-helpers";

interface QueryParams {
	queryString?: Accessor<string>;
}

/** Lists routines by label. An empty query returns all routines. */
const useGetRoutines = (params?: QueryHook<QueryParams>) => {
	const queryParams = createMemo(() =>
		serviceHelpers.getQueryParams<QueryParams>(params?.queryParams ?? {}),
	);
	const queryKey = createMemo(() => serviceHelpers.getQueryKey(queryParams()));

	return useQuery(() => ({
		queryKey: [...queryKeys.agent.routines(), queryKey(), params?.key?.()],
		queryFn: () =>
			request<ResponseBody<AgentRoutine[]>>({
				url: "/api/v1/agent/routines",
				query: queryParams().queryString
					? queryParams()
					: { perPage: -1, sort: { label: "asc" } },
			}),
		placeholderData: keepPreviousRows,
		get enabled() {
			return params?.enabled ? params.enabled() : true;
		},
	}));
};

export default useGetRoutines;
