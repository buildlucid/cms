import type { DocumentEnvironmentStatus, ReviewOverview } from "@types";
import { TbOutlineArrowUpRight } from "solid-icons/tb";
import { type Component, createMemo, Match, Show, Switch } from "solid-js";
import Pill from "@/components/Pill/Pill";
import T from "@/translations";
import {
	documentEnvironmentStatusVariants,
	getDocumentEnvironmentStatusLabel,
} from "@/utils/document-environment-status";

export type EnvironmentCounts = Pick<
	ReviewOverview["collections"][number]["environments"][number],
	"inSync" | "outOfSync" | "unpublished"
>;

/** Reserve the link arrow's space in totals so counts wrap and align with the rows above. */
const StatusCount: Component<{ href?: string; label: string }> = (props) => (
	<Show
		when={props.href}
		fallback={
			<span class="inline-flex min-h-6 items-center pe-4 wrap-anywhere">
				{props.label}
			</span>
		}
	>
		{(href) => (
			<a
				href={href()}
				class="inline-flex min-h-6 items-center gap-1 rounded-sm wrap-anywhere text-body underline-offset-2 transition-colors hover:text-title hover:underline focus-ring"
			>
				{props.label}
				<TbOutlineArrowUpRight
					size={12}
					aria-hidden="true"
					class="shrink-0 text-icon"
				/>
			</a>
		)}
	</Show>
);

/** Shows environment counts against latest with optional status links, or one document's status for single collections. */
const EnvironmentStatus: Component<{
	counts: EnvironmentCounts;
	single?: boolean;
	/** Where each status's documents are listed. Unset for totals. */
	href?: (status: Exclude<DocumentEnvironmentStatus, "in-sync">) => string;
}> = (props) => {
	// ----------------------------------------
	// Memos
	const total = createMemo(
		() =>
			props.counts.inSync + props.counts.outOfSync + props.counts.unpublished,
	);
	const singleStatus = createMemo((): DocumentEnvironmentStatus => {
		if (props.counts.unpublished > 0) return "unpublished";
		if (props.counts.outOfSync > 0) return "out-of-sync";
		return "in-sync";
	});

	// ----------------------------------------
	// Functions
	const percent = (count: number) => `${(count / total()) * 100}%`;

	// ----------------------------------------
	// Render
	return (
		<Switch>
			<Match when={total() === 0}>
				<span class="text-xs text-muted">
					{T()("review.environments.none")}
				</span>
			</Match>
			<Match when={props.single}>
				<Pill dot variant={documentEnvironmentStatusVariants[singleStatus()]}>
					{getDocumentEnvironmentStatusLabel(singleStatus())}
				</Pill>
			</Match>
			<Match when={true}>
				<div class="flex w-full max-w-60 flex-col gap-1">
					<div
						class="flex h-1 w-full overflow-hidden rounded-full bg-soft"
						aria-hidden="true"
					>
						<span
							class="bg-success motion-safe:transition-[width]"
							style={{ width: percent(props.counts.inSync) }}
						/>
						<span
							class="bg-warning motion-safe:transition-[width]"
							style={{ width: percent(props.counts.outOfSync) }}
						/>
					</div>
					<p class="flex min-h-6 flex-wrap items-center gap-x-3 text-xs text-muted">
						<Show when={props.counts.inSync === total()}>
							{T()("review.environments.synced")}
						</Show>
						<Show when={props.counts.outOfSync > 0}>
							<StatusCount
								href={props.href?.("out-of-sync")}
								label={T()("review.environments.behind", {
									count: props.counts.outOfSync,
								})}
							/>
						</Show>
						<Show when={props.counts.unpublished > 0}>
							<StatusCount
								href={props.href?.("unpublished")}
								label={T()("review.environments.unpublished", {
									count: props.counts.unpublished,
								})}
							/>
						</Show>
					</p>
				</div>
			</Match>
		</Switch>
	);
};

export default EnvironmentStatus;
