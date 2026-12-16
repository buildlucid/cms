import type { ResponseBody } from "@types";
import { queryKeys } from "@/services/query-keys";
import T from "@/translations";
import request from "@/utils/request";
import serviceHelpers from "@/utils/service-helpers";

interface Params {
	id: number;
	body: {
		folderId: number | null;
	};
}

export const moveFolderReq = (params: Params) => {
	return request<ResponseBody<null>>({
		url: `/api/v1/media/${params.id}/move`,
		csrf: true,
		method: "PATCH",
		body: params.body,
	});
};

interface UseMoveFolderProps {
	onSuccess?: (_id: number) => void;
	onError?: () => void;
}

const useMoveFolder = (props?: UseMoveFolderProps) => {
	return serviceHelpers.useMutationWrapper<Params, ResponseBody<null>>({
		mutationFn: moveFolderReq,
		getSuccessToast: () => ({
			title: T()("toasts.media.moved.title"),
		}),
		invalidates: [
			queryKeys.media.all(),
			queryKeys.mediaFolders.list(),
			queryKeys.mediaFolders.hierarchy(),
		],
		onSuccess: (_, { id }) => props?.onSuccess?.(id),
		onError: props?.onError,
	});
};

export default useMoveFolder;
