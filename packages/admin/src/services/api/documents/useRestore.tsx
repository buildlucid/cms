import type { ResponseBody } from "@types";
import { queryKeys } from "@/services/query-keys";
import T from "@/translations";
import request from "@/utils/request";
import serviceHelpers from "@/utils/service-helpers";

interface Params {
	collectionKey: string;
	body: {
		ids: Array<number>;
	};
}

export const restoreReq = (params: Params) => {
	return request<ResponseBody>({
		url: `/api/v1/documents/${params.collectionKey}/restore`,
		csrf: true,
		method: "POST",
		body: params.body,
	});
};

interface UseRestoreProps {
	onSuccess?: (_ids: number[]) => void;
	onError?: () => void;
}

const useRestore = (props?: UseRestoreProps) => {
	// -----------------------------
	// Mutation
	return serviceHelpers.useMutationWrapper<Params, ResponseBody>({
		mutationFn: restoreReq,
		getSuccessToast: (_, { body }) => ({
			title: T()("toasts.documents.restore.title", { count: body.ids.length }),
		}),
		invalidates: [queryKeys.documents.all(), queryKeys.requests.all()],
		onSuccess: (_, { body }) => props?.onSuccess?.(body.ids),
		onError: props?.onError,
	});
};

export default useRestore;
