import { queryKeys } from "@/services/query-keys";
import T from "@/translations";
import request from "@/utils/request";
import serviceHelpers from "@/utils/service-helpers";

interface Params {
	id: number;
}

export const deleteSingleReq = (params: Params) => {
	return request<undefined>({
		url: `/api/v1/media/${params.id}`,
		csrf: true,
		method: "DELETE",
	});
};

interface UseDeleteProps {
	onSuccess?: (_id: number) => void;
	onError?: () => void;
}

const useDeleteSingle = (props: UseDeleteProps) => {
	// -----------------------------
	// Mutation
	return serviceHelpers.useMutationWrapper<Params, undefined>({
		mutationFn: deleteSingleReq,
		getSuccessToast: () => ({
			title: T()("toasts.media.deleted.title", { count: 1 }),
		}),
		invalidates: [queryKeys.media.lists(), queryKeys.mediaFolders.list()],
		onSuccess: (_, { id }) => props.onSuccess?.(id),
		onError: props.onError,
	});
};

export default useDeleteSingle;
