import { queryKeys } from "@/services/query-keys";
import T from "@/translations";
import request from "@/utils/request";
import serviceHelpers from "@/utils/service-helpers";

interface Params {
	body: {
		folderIds: Array<number>;
		mediaIds: Array<number>;
		recursiveMedia: boolean;
	};
}

export const deleteBatchReq = (params: Params) => {
	return request<undefined>({
		url: "/api/v1/media/batch",
		csrf: true,
		method: "DELETE",
		body: params.body,
	});
};

interface UseDeleteBatchProps {
	onSuccess?: () => void;
	onError?: () => void;
}

const useDeleteBatch = (props: UseDeleteBatchProps) => {
	// -----------------------------
	// Mutation
	return serviceHelpers.useMutationWrapper<Params, undefined>({
		mutationFn: deleteBatchReq,
		getSuccessToast: (_, { body }) => {
			const folders = body.folderIds.length;
			const files = body.mediaIds.length;
			if (!folders) {
				return { title: T()("toasts.media.deleted.title", { count: files }) };
			}
			if (!files) {
				return {
					title: T()("toasts.media.folders.deleted.title", { count: folders }),
				};
			}
			return { title: T()("toasts.media.batch.deleted.title") };
		},
		invalidates: [
			queryKeys.media.lists(),
			queryKeys.mediaFolders.list(),
			queryKeys.mediaFolders.hierarchy(),
		],
		onSuccess: props.onSuccess,
		onError: props.onError,
	});
};

export default useDeleteBatch;
