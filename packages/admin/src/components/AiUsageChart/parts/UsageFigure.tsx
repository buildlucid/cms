import type { AiUsageChart, AiUsageChartMetric } from "@types";
import type { ChartData, ChartOptions } from "chart.js";
import { TbOutlineChartLine } from "solid-icons/tb";
import { type Component, createMemo, Show } from "solid-js";
import CardState from "@/components/CardState/CardState";
import { LineChart } from "@/components/LineChart/LineChart";
import themeStore from "@/store/themeStore/themeStore";
import T from "@/translations";
import {
	formatAiCreditAmount,
	formatAiCredits,
	formatAiUsageNumber,
	getAiUsageChartMetricLabel,
} from "@/utils/ai-usage";
import dateHelpers from "@/utils/date-helpers";
import DailyValues from "./DailyValues";
import UsageMetrics from "./UsageMetrics";

const metricColors = {
	credits: ["chart-cost", "chart-cost-fill"],
	totalTokens: ["primary", "chart-total-fill"],
	requests: ["chart-requests", "chart-requests-fill"],
} satisfies Record<AiUsageChartMetric, [string, string]>;

const fullDate = (date: string) =>
	dateHelpers.formatDate(date, { localDateOnly: true }) ?? date;

/** The plot and its tabular equivalent use the same days and values. */
const UsageFigure: Component<{
	data: AiUsageChart;
	metric: AiUsageChartMetric;
	onMetricChange: (metric: AiUsageChartMetric) => void;
}> = (props) => {
	// ----------------------------------
	// Memos
	const series = createMemo(() =>
		props.data.series.find((item) => item.metric === props.metric),
	);
	const label = createMemo(() =>
		T()("ai.usage.charts.label", {
			metric: getAiUsageChartMetricLabel(props.metric),
			start: fullDate(props.data.startDate),
			end: fullDate(props.data.endDate),
		}),
	);
	const palette = createMemo(() => {
		themeStore.resolved();
		const styles = getComputedStyle(document.documentElement);
		const color = (name: string) =>
			styles.getPropertyValue(`--lucid-${name}`).trim();
		const [line, fill] = metricColors[props.metric];
		return {
			line: color(line),
			fill: color(fill),
			pointBorder: color("chart-point-border"),
			border: color("border"),
			grid: color("chart-grid"),
			tooltip: color("chart-tooltip"),
			title: color("title"),
			body: color("body"),
		};
	});
	const chartData = createMemo<ChartData<"line">>(() => {
		const points = series()?.points ?? [];
		const dates = new Intl.DateTimeFormat(undefined, {
			month: "short",
			day: "numeric",
			timeZone: "UTC",
			year:
				props.data.startDate.slice(0, 4) !== props.data.endDate.slice(0, 4)
					? "2-digit"
					: undefined,
		});
		return {
			labels: points.map((point) => dates.format(new Date(point.date))),
			datasets: [
				{
					label: getAiUsageChartMetricLabel(props.metric),
					data: points.map((point) => point.value),
					borderColor: palette().line,
					backgroundColor: palette().fill,
					pointBackgroundColor: palette().line,
					pointBorderColor: palette().pointBorder,
					pointHoverRadius: 5,
					pointRadius: points.length > 40 ? 0 : 3,
					borderWidth: 2,
					cubicInterpolationMode: "monotone",
					fill: true,
				},
			],
		};
	});
	const options = createMemo<ChartOptions<"line">>(() => ({
		responsive: true,
		maintainAspectRatio: false,
		animation: false,
		interaction: { intersect: false, mode: "index" },
		plugins: {
			legend: { display: false },
			tooltip: {
				backgroundColor: palette().tooltip,
				borderColor: palette().border,
				borderWidth: 1,
				titleColor: palette().title,
				bodyColor: palette().body,
				displayColors: false,
				callbacks: {
					title: ([item]) => {
						const date = item && series()?.points[item.dataIndex]?.date;
						return date ? fullDate(date) : "";
					},
					label: (context) => {
						const value = context.parsed.y ?? 0;
						return props.metric === "credits"
							? formatAiCredits(value)
							: `${getAiUsageChartMetricLabel(props.metric)}: ${formatAiUsageNumber(value)}`;
					},
				},
			},
		},
		scales: {
			x: {
				grid: { display: false },
				ticks: {
					color: palette().body,
					maxRotation: 0,
					maxTicksLimit: 8,
					autoSkipPadding: 16,
				},
			},
			y: {
				beginAtZero: true,
				grid: { color: palette().grid },
				ticks: {
					color: palette().body,
					maxTicksLimit: 6,
					precision: props.metric === "credits" ? 2 : 0,
					callback: (value) =>
						props.metric === "credits"
							? formatAiCreditAmount(Number(value))
							: formatAiUsageNumber(Number(value)),
				},
			},
		},
	}));

	// ----------------------------------
	// Render
	return (
		<>
			<UsageMetrics
				totals={props.data.totals}
				metric={props.metric}
				onChange={props.onMetricChange}
				accent={palette().line}
			/>
			<Show
				when={props.data.totals.requests > 0 && series()}
				fallback={
					<CardState
						icon={<TbOutlineChartLine />}
						title={T()("ai.usage.charts.empty.title")}
						description={T()("ai.usage.charts.empty.description")}
					/>
				}
			>
				{(current) => (
					<>
						<div class="p-4 @xl/setting-card:p-5">
							<div class="relative h-52 @lg/setting-card:h-64">
								<LineChart
									data={chartData()}
									options={options()}
									class="h-full w-full"
									ariaLabel={label()}
								/>
							</div>
						</div>
						<DailyValues
							series={current()}
							label={label()}
							sessions={props.data.totals.sessions}
						/>
					</>
				)}
			</Show>
		</>
	);
};

export default UsageFigure;
