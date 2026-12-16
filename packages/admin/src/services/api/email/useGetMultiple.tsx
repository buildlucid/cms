import type { Email, ResponseBody } from "@types";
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
		recipient?: Accessor<string>;
		subject?: Accessor<string>;
		currentStatus?: Accessor<string[]>;
		type?: Accessor<string[]>;
		template?: Accessor<string>;
		priority?: Accessor<string[]>;
		isSystem?: Accessor<1 | 0> | 1 | 0;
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
		queryKey: [...queryKeys.email.list(), queryKey(), params.key?.()],
		queryFn: () =>
			request<ResponseBody<Email[]>>({
				url: "/api/v1/emails",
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
