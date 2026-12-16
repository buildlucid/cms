import { queryKeys } from "@/services/query-keys";
import T from "@/translations";
import request from "@/utils/request";
import serviceHelpers from "@/utils/service-helpers";

interface Params {
	body: {
		ids: Array<number>;
	};
}

export const restoreReq = (params: Params) => {
	return request<undefined>({
		url: "/api/v1/media/restore",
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
	return serviceHelpers.useMutationWrapper<Params, undefined>({
		mutationFn: restoreReq,
		getSuccessToast: (_, { body }) => ({
			title: T()("toasts.media.restore.title", { count: body.ids.length }),
		}),
		invalidates: [
			queryKeys.media.all(),
			queryKeys.mediaFolders.list(),
			queryKeys.mediaFolders.hierarchy(),
		],
		onSuccess: (_, { body }) => props?.onSuccess?.(body.ids),
		onError: props?.onError,
	});
};

export default useRestore;
