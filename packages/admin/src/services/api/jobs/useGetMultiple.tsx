import type { Job, ResponseBody } from "@types";
import { type Accessor, createMemo } from "solid-js";
import { useQuery } from "@/hooks/useQuery/useQuery";
import { keepPreviousRows } from "@/services/queries/keep-previous-rows";
import { queryKeys } from "@/services/query-keys";
import type { QueryHook } from "@/types/utils";
import request from "@/utils/request";
import serviceHelpers from "@/utils/service-helpers";

interface QueryParams {
	queryString?: Accessor<string>;
	filters?: {
		jobId?: Accessor<string>;
		jobKey?: Accessor<string>;
		scheduleKey?: Accessor<string | undefined>;
		status?: Accessor<string[]>;
		queueAdapterKey?: Accessor<string>;
	};
	perPage?: number;
}

const useGetMultiple = (params: QueryHook<QueryParams>) => {
	const queryParams = createMemo(() =>
		serviceHelpers.getQueryParams<QueryParams>(params.queryParams),
	);
	const queryKey = createMemo(() => serviceHelpers.getQueryKey(queryParams()));

	// -----------------------------
	// Query
	return useQuery(() => ({
		queryKey: [...queryKeys.jobs.list(), queryKey(), params.key?.()],
		queryFn: () =>
			request<ResponseBody<Job[]>>({
				url: "/api/v1/jobs",
				query: queryParams(),
				method: "GET",
			}),
		placeholderData: keepPreviousRows,
		get enabled() {
			return params.enabled ? params.enabled() : true;
		},
	}));
};

export default useGetMultiple;
