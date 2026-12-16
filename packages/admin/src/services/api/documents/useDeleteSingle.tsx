import type { ResponseBody } from "@types";
import { queryKeys } from "@/services/query-keys";
import T from "@/translations";
import request from "@/utils/request";
import serviceHelpers from "@/utils/service-helpers";

interface Params {
	id: number;
	collectionKey: string;
}

export const deleteSingleReq = (params: Params) => {
	return request<ResponseBody<null>>({
		url: `/api/v1/documents/${params.collectionKey}/${params.id}`,
		csrf: true,
		method: "DELETE",
	});
};

interface UseDeleteProps {
	onSuccess?: (_id: number) => void;
	onError?: () => void;
	getCollectionName: () => string;
}

const useDeleteSingle = (props: UseDeleteProps) => {
	// -----------------------------
	// Mutation
	return serviceHelpers.useMutationWrapper<Params, ResponseBody<null>>({
		mutationFn: deleteSingleReq,
		getSuccessToast: () => ({
			title: T()("toasts.common.deleted.title", {
				name: props.getCollectionName(),
			}),
		}),
		invalidates: [queryKeys.documents.all(), queryKeys.requests.all()],
		onSuccess: (_, { id }) => props.onSuccess?.(id),
		onError: props.onError,
	});
};

export default useDeleteSingle;
