import type { AiUsageChart, AiUsageChartMetric } from "@types";
import { type Component, For } from "solid-js";
import T from "@/translations";
import {
	aiUsageChartMetrics,
	formatAiCreditAmount,
	formatAiUsageNumber,
	getAiUsageChartMetricLabel,
} from "@/utils/ai-usage";

/** Select a total to see its daily values in the chart and table. */
const UsageMetrics: Component<{
	totals: AiUsageChart["totals"];
	metric: AiUsageChartMetric;
	onChange: (metric: AiUsageChartMetric) => void;
	accent: string;
}> = (props) => {
	// ----------------------------------------
	// Render
	return (
		<div
			role="group"
			aria-label={T()("ai.usage.charts.metric")}
			class="grid grid-cols-3 divide-x divide-line border-b border-line"
		>
			<For each={aiUsageChartMetrics}>
				{(metric) => (
					<button
						type="button"
						aria-pressed={props.metric === metric ? "true" : "false"}
						onClick={() => props.onChange(metric)}
						style={{ "--metric-color": props.accent }}
						class="flex min-w-0 flex-col gap-1 px-2.5 py-3 text-start focus-ring-inset hover:bg-card-hover aria-pressed:bg-soft aria-pressed:inset-shadow-[0_-2px_var(--metric-color)] @sm/setting-card:px-4 @xl/setting-card:px-5 @xl/setting-card:py-4"
					>
						<span class="text-xs text-subtitle wrap-anywhere">
							{getAiUsageChartMetricLabel(metric)}
						</span>
						<span class="text-sm font-medium tabular-nums text-title wrap-anywhere @sm/setting-card:text-lg @xl/setting-card:text-xl">
							{metric === "credits"
								? formatAiCreditAmount(props.totals.credits)
								: formatAiUsageNumber(props.totals[metric])}
						</span>
					</button>
				)}
			</For>
		</div>
	);
};

export default UsageMetrics;
