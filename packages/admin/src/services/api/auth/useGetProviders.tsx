import type { AuthProviders, ResponseBody } from "@types";
import { useQuery } from "@/hooks/useQuery/useQuery";
import { queryKeys } from "@/services/query-keys";
import type { QueryHook } from "@/types/utils";
import request from "@/utils/request";

// oxlint-disable-next-line typescript/no-empty-object-type -- this endpoint takes no query parameters
interface QueryParams {}

const useGetProviders = (
	params: QueryHook<QueryParams> & { displayErrorToast?: boolean },
) => {
	return useQuery(() => ({
		queryKey: [...queryKeys.auth.providers(), params.key?.()],
		queryFn: () =>
			request<ResponseBody<AuthProviders>>({
				url: "/api/v1/auth/providers",
				method: "GET",
				displayErrorToast: params.displayErrorToast,
			}),
		retry: 0,
		get enabled() {
			return params.enabled ? params.enabled() : true;
		},
		get refetchOnWindowFocus() {
			return params.refetchOnWindowFocus ?? false;
		},
	}));
};

export default useGetProviders;
