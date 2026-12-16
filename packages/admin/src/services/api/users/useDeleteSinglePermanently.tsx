import type { ResponseBody, Role } from "@types";
import { queryKeys } from "@/services/query-keys";
import T from "@/translations";
import request from "@/utils/request";
import serviceHelpers from "@/utils/service-helpers";

interface Params {
	id: number;
}

export const deleteSinglePermanentlyReq = (params: Params) => {
	return request<ResponseBody<Role>>({
		url: `/api/v1/users/${params.id}/permanent`,
		csrf: true,
		method: "DELETE",
	});
};

interface UseDeleteProps {
	onSuccess?: (_id: number) => void;
	onError?: () => void;
}

const useDeleteSinglePermanently = (props: UseDeleteProps) => {
	// -----------------------------
	// Mutation
	return serviceHelpers.useMutationWrapper<Params, ResponseBody<Role>>({
		mutationFn: deleteSinglePermanentlyReq,
		getSuccessToast: () => ({
			title: T()("toasts.users.deleted.title", { count: 1 }),
		}),
		invalidates: [queryKeys.users.list(), queryKeys.users.detail()],
		onSuccess: (_, { id }) => props.onSuccess?.(id),
		onError: props.onError,
	});
};

export default useDeleteSinglePermanently;
