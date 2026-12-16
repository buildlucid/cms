import type { RequestOverview } from "@types";
import classnames from "classnames";
import { type Component, For, Show } from "solid-js";
import MissingValue from "@/components/MissingValue/MissingValue";
import StatusIndicator from "@/components/StatusIndicator/StatusIndicator";
import {
	countRequestQueue,
	getRequestQueueRoute,
	requestQueues,
} from "@/utils/requests";

/**
 * The open request queues as counts, each linking to its requests. Empty queues are
 * muted, so the ones holding requests stand out.
 */
const RequestQueues: Component<{
	overview: RequestOverview | undefined;
	loading?: boolean;
}> = (props) => {
	// ----------------------------------------
	// Render
	return (
		<div class="@container/queues">
			<ul class="grid grid-cols-2 gap-2 @lg/queues:grid-cols-4">
				<For each={requestQueues}>
					{(queue) => (
						<li class="min-w-0">
							<a
								href={getRequestQueueRoute(queue)}
								class="flex h-full flex-col gap-2 rounded-lg border border-border bg-input p-3 transition-colors hover:border-control hover:bg-card-hover focus-ring @lg/queues:p-3.5"
							>
								<span class="flex items-center gap-2 text-ui font-medium text-body">
									<StatusIndicator size="xs" variant={queue.indicator} />
									<span class="wrap-anywhere">{queue.label()}</span>
								</span>
								<Show
									when={!props.loading && props.overview}
									fallback={
										<Show
											when={props.loading}
											fallback={
												<span class="mt-auto text-2xl">
													<MissingValue />
												</span>
											}
										>
											<span class="skeleton mt-auto h-8 w-8" />
										</Show>
									}
								>
									{(overview) => (
										<span
											class={classnames(
												"mt-auto text-2xl font-semibold tracking-tight tabular-nums",
												countRequestQueue(overview(), queue) > 0
													? "text-title"
													: "text-muted",
											)}
										>
											{countRequestQueue(overview(), queue)}
										</span>
									)}
								</Show>
							</a>
						</li>
					)}
				</For>
			</ul>
		</div>
	);
};

export default RequestQueues;
