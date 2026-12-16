import type { ResponseBody, User } from "@types";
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
		firstName?: Accessor<string>;
		lastName?: Accessor<string>;
		email?: Accessor<string>;
		username?: Accessor<string | undefined>;
		id?: Accessor<number | number[]>;
		isDeleted?: Accessor<1 | 0> | 1 | 0;
	};
	perPage?: Accessor<number> | number;
}

const useGetMultiple = (params: QueryHook<QueryParams>) => {
	const queryParams = createMemo(() =>
		serviceHelpers.getQueryParams<QueryParams>(params?.queryParams || {}),
	);
	const queryKey = createMemo(() => serviceHelpers.getQueryKey(queryParams()));

	// -----------------------------
	// Query
	return useQuery(() => ({
		queryKey: [...queryKeys.users.list(), queryKey(), params.key?.()],
		queryFn: () =>
			request<ResponseBody<User[]>>({
				url: "/api/v1/users",
				query: queryParams(),
				method: "GET",
			}),
		placeholderData: keepPreviousRows,
		get enabled() {
			return params?.enabled ? params.enabled() : true;
		},
	}));
};

export default useGetMultiple;
