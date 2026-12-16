import type { DocumentEnvironmentStatus } from "@types";
import classNames from "classnames";
import { TbOutlineCheck } from "solid-icons/tb";
import { type Component, createMemo, For, Show } from "solid-js";
import DateText from "@/components/DateText/DateText";
import type {
	TimelineItem,
	UseDocumentHistoryState,
} from "@/hooks/useDocumentHistoryState/useDocumentHistoryState";
import { getDocumentEnvironmentStatusLabel } from "@/utils/document-environment-status";

const TimelineCard: Component<{
	item: TimelineItem;
	state: UseDocumentHistoryState;
	onSelect: (item: TimelineItem) => void;
}> = (props) => {
	// ----------------------------------------
	// Memos
	const selected = createMemo(() => props.state.isItemSelected(props.item));
	const environment = createMemo<DocumentEnvironmentStatus | undefined>(() => {
		if (props.item.type !== "environment") return;
		if (!props.item.isPublished) return "unpublished";
		return props.item.inSyncWithPromotedFrom ? "in-sync" : "out-of-sync";
	});

	// ----------------------------------------
	// Render
	return (
		<div class="relative min-w-0">
			<button
				type="button"
				aria-current={selected() ? "true" : undefined}
				disabled={environment() === "unpublished"}
				onClick={() => props.onSelect(props.item)}
				class={classNames(
					"relative flex w-full min-w-0 gap-2 rounded-lg border p-3 text-start transition-colors focus-ring disabled:cursor-not-allowed",
					selected()
						? "border-focus bg-primary-low"
						: "border-border bg-card enabled:hover:bg-card-hover",
				)}
			>
				<span
					aria-hidden="true"
					class={classNames(
						"absolute top-1/2 -start-[1.375rem] size-2.5 -translate-y-1/2 rounded-full border-2 border-background ring-1",
						selected() ? "bg-primary ring-focus" : "bg-muted ring-control",
					)}
				/>
				<span class="flex min-w-0 grow flex-col gap-1 wrap-anywhere">
					<span class="text-sm font-semibold text-title">
						{props.state.itemTitle(props.item)}
					</span>
					<Show when={environment()}>
						{(status) => (
							<span
								class={classNames(
									"text-ui",
									status() === "out-of-sync" ? "text-warning" : "text-body",
								)}
							>
								{getDocumentEnvironmentStatusLabel(status())}
							</span>
						)}
					</Show>
					<Show when={props.item.timelineAt}>
						<span class="text-ui text-muted">
							<DateText date={props.item.timelineAt} includeTime />
						</span>
					</Show>
				</span>
				<Show when={selected()}>
					<TbOutlineCheck
						size={16}
						class="mt-0.5 shrink-0 text-primary"
						aria-hidden="true"
					/>
				</Show>
			</button>
			<Show when={props.item.environmentVersions?.length}>
				<div class="ms-2 space-y-2 border-s border-dashed border-control ps-4 pt-2">
					<For each={props.item.environmentVersions}>
						{(item) => (
							<TimelineCard
								item={item}
								state={props.state}
								onSelect={props.onSelect}
							/>
						)}
					</For>
				</div>
			</Show>
		</div>
	);
};
export default TimelineCard;
