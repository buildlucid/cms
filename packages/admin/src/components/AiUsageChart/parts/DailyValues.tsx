import type { AiUsageChart } from "@types";
import { TbOutlineChevronDown } from "solid-icons/tb";
import {
	type Component,
	createEffect,
	createSignal,
	For,
	Show,
} from "solid-js";
import T from "@/translations";
import {
	formatAiUsageChartValue,
	formatAiUsageNumber,
	getAiUsageChartMetricLabel,
} from "@/utils/ai-usage";
import dateHelpers from "@/utils/date-helpers";

/** The point values behind the chart, also available without hovering over the canvas. */
const DailyValues: Component<{
	series: AiUsageChart["series"][number];
	label: string;
	sessions: number;
}> = (props) => {
	// ----------------------------------
	// State & Hooks
	const [expanded, setExpanded] = createSignal(false);
	const [scrollable, setScrollable] = createSignal(false);
	let scrollArea: HTMLDivElement | undefined;

	// ----------------------------------
	// Effects
	createEffect(expanded, (open) => {
		const area = scrollArea;
		if (!open || !area) return;
		const observer = new ResizeObserver(() =>
			setScrollable(
				area.scrollHeight > area.clientHeight ||
					area.scrollWidth > area.clientWidth,
			),
		);
		observer.observe(area);
		if (area.firstElementChild) observer.observe(area.firstElementChild);
		return () => observer.disconnect();
	});

	// ----------------------------------
	// Render
	return (
		<details
			class="group/daily border-t border-line"
			onToggle={(event) => setExpanded(event.currentTarget.open)}
		>
			<summary class="flex min-h-10 cursor-pointer list-none items-center gap-2 px-4 text-ui font-medium text-subtitle transition-colors hover:bg-card-hover focus-ring-inset @xl/setting-card:px-5 [&::-webkit-details-marker]:hidden">
				<TbOutlineChevronDown
					size={14}
					aria-hidden="true"
					class="shrink-0 text-icon group-open/daily:rotate-180"
				/>
				{T()("ai.usage.charts.daily")}
				<span class="ms-auto flex items-center gap-1.5 text-muted font-normal">
					{T()("ai.usage.sessions")}
					<span class="tabular-nums font-medium text-subtitle">
						{formatAiUsageNumber(props.sessions)}
					</span>
				</span>
			</summary>
			<Show when={expanded()}>
				<div
					ref={scrollArea}
					role={scrollable() ? "group" : undefined}
					tabindex={scrollable() ? 0 : undefined}
					aria-label={scrollable() ? props.label : undefined}
					class="isolate max-h-64 overflow-y-auto scrollbar focus-ring-inset"
				>
					<table class="w-full text-start text-ui tabular-nums">
						<caption class="sr-only">{props.label}</caption>
						<thead class="sticky top-0 bg-soft text-subtitle">
							<tr>
								<th
									scope="col"
									class="px-4 py-2 text-start font-medium @xl/setting-card:px-5"
								>
									{T()("common.date")}
								</th>
								<th
									scope="col"
									class="px-4 py-2 text-end font-medium @xl/setting-card:px-5"
								>
									{getAiUsageChartMetricLabel(props.series.metric)}
								</th>
							</tr>
						</thead>
						<tbody class="divide-y divide-line text-body">
							<For each={props.series.points}>
								{(point) => (
									<tr class="hover:bg-card-hover">
										<th
											scope="row"
											class="px-4 py-2 text-start font-normal @xl/setting-card:px-5"
										>
											<time datetime={point.date}>
												{dateHelpers.formatDate(point.date, {
													localDateOnly: true,
												}) ?? point.date}
											</time>
										</th>
										<td class="px-4 py-2 text-end @xl/setting-card:px-5">
											{formatAiUsageChartValue({
												metric: props.series.metric,
												value: point.value,
											})}
										</td>
									</tr>
								)}
							</For>
						</tbody>
					</table>
				</div>
			</Show>
		</details>
	);
};
export default DailyValues;
