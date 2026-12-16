import type { RequestSummary } from "@types";
import { type Component, For, Show } from "solid-js";
import Skeleton from "@/components/Skeleton/Skeleton";
import StatusIndicator from "@/components/StatusIndicator/StatusIndicator";
import T from "@/translations";
import { getRequestState, requestStates } from "@/utils/requests";
import { getRequestRoute } from "@/utils/route-helpers";

/** Requests linked to a document or revision. */
const RequestCompactList: Component<{
	requests: RequestSummary[];
	loading?: boolean;
}> = (props) => {
	// ----------------------------------------
	// Render
	return (
		<div>
			<Show when={props.loading}>
				<Skeleton>
					<span class="block h-12 skeleton" />
				</Skeleton>
			</Show>
			<Show when={!props.loading && props.requests.length === 0}>
				<p class="text-xs text-muted">{T()("requests.document.none")}</p>
			</Show>
			<ul class="flex flex-col gap-0.5">
				<For each={props.requests}>
					{(request) => (
						<li>
							<a
								href={getRequestRoute({ requestId: request.id })}
								class="-mx-1.5 flex min-w-0 items-start gap-2 rounded-md p-1.5 transition-colors hover:bg-card-hover focus-ring"
							>
								<span class="flex h-[1lh] shrink-0 items-center text-ui">
									<StatusIndicator
										size="xs"
										variant={requestStates[getRequestState(request)].indicator}
									/>
								</span>
								<span class="flex min-w-0 grow flex-col gap-0.5">
									<span class="line-clamp-2 text-ui font-medium text-title wrap-anywhere">
										{request.title}
									</span>
									<span class="flex flex-wrap items-center gap-x-1.5 text-xs text-muted">
										{requestStates[getRequestState(request)].label()}
										<span aria-hidden="true">·</span>
										{T()("requests.documents.count", {
											count: request.documents.length,
										})}
									</span>
								</span>
							</a>
						</li>
					)}
				</For>
			</ul>
		</div>
	);
};

export default RequestCompactList;
