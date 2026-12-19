import type { AiModelCatalog, ResponseBody } from "@types";
import type { Accessor } from "solid-js";
import { useQuery } from "@/hooks/useQuery/useQuery";
import { queryKeys } from "@/services/query-keys";
import { getAgentUnavailableReason } from "@/utils/agent-access";
import request from "@/utils/request";

/** Gets the models an agent offers. With a routine, its model becomes the default. */
const useGetModels = (params: {
	agentKey: Accessor<string | undefined>;
	routineId?: Accessor<string | undefined>;
}) =>
	useQuery(() => ({
		queryKey: queryKeys.agent.modelCatalog(
			params.agentKey(),
			params.routineId?.(),
		),
		queryFn: () =>
			request<ResponseBody<AiModelCatalog>>({
				url: `/api/v1/agent/models/${encodeURIComponent(params.agentKey() ?? "")}`,
				query: {
					queryString: params.routineId?.()
						? `routineId=${params.routineId()}`
						: undefined,
				},
			}),
		enabled:
			params.agentKey() !== undefined &&
			getAgentUnavailableReason() === undefined,
		staleTime: 60_000,
	}));

export default useGetModels;
