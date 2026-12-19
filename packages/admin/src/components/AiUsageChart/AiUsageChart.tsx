import type { AiUsageChartMetric } from "@types";
import { type Component, createMemo, createSignal, Show } from "solid-js";
import DrawerSelectInput from "@/components/DrawerSelectInput/DrawerSelectInput";
import ErrorMessage from "@/components/ErrorMessage/ErrorMessage";
import InfoRow from "@/components/InfoRow/InfoRow";
import Input from "@/components/Input/Input";
import QueryBoundary from "@/components/QueryBoundary/QueryBoundary";
import Select from "@/components/Select/Select";
import UserDisplay from "@/components/UserDisplay/UserDisplay";
import UserSelectDrawer from "@/components/UserSelectDrawer/UserSelectDrawer";
import api from "@/services/api";
import T from "@/translations";
import {
	getAiUsageChartMetricOptions,
	getAiUsageFeatureOptions,
	getDefaultAiUsageChartDates,
	isAiUsageChartMetric,
} from "@/utils/ai-usage";
import helpers from "@/utils/helpers";
import type { UserRelationRef } from "@/utils/relation-field-helpers";
import UsageFigure from "./parts/UsageFigure";

const defaultMetric: AiUsageChartMetric = "credits";
const allFeaturesValue = "__all-features";

export const AiUsageChart: Component = () => {
	// ----------------------------------
	// State & Hooks
	const defaultDates = getDefaultAiUsageChartDates();
	const [metric, setMetric] = createSignal<AiUsageChartMetric>(defaultMetric);
	const [featureKey, setFeatureKey] = createSignal<string>(allFeaturesValue);
	const [startDate, setStartDate] = createSignal(defaultDates.startDate);
	const [endDate, setEndDate] = createSignal(defaultDates.endDate);
	const [user, setUser] = createSignal<UserRelationRef>();
	const [userPickerOpen, setUserPickerOpen] = createSignal(false);

	// ----------------------------------
	// Queries
	const dateError = createMemo(() => {
		if (!startDate() || !endDate()) {
			return T()("ai.usage.charts.dates.required");
		}
		if (startDate() > endDate()) return T()("ai.usage.charts.dates.invalid");
	});
	const usageChart = api.ai.useGetUsageChart({
		queryParams: {
			dimension: () => "day",
			metrics: () => [metric()],
			startDate,
			endDate,
			featureKey: () =>
				featureKey() === allFeaturesValue ? undefined : featureKey(),
			userId: () => user()?.id,
		},
		enabled: () => !dateError(),
	});

	// ----------------------------------
	// Memos
	const metricOptions = createMemo(() => getAiUsageChartMetricOptions());
	const featureOptions = createMemo(() => [
		{
			value: allFeaturesValue,
			label: T()("common.all"),
		},
		...getAiUsageFeatureOptions(),
	]);
	const selectedUsers = createMemo(() => {
		const selected = user();
		return selected ? [selected] : [];
	});
	// ----------------------------------------
	// Render
	//* the filters sit above the card, like the sessions toolbar, so the card holds only the chart and its totals
	return (
		<div class="@container/usage flex flex-col gap-3">
			<div class="grid min-w-0 grid-cols-1 gap-3 @min-[19rem]/usage:grid-cols-2 @lg/usage:grid-cols-6 @min-[49rem]/usage:grid-cols-5">
				<Select
					class="@lg/usage:col-span-2 @min-[49rem]/usage:col-span-1"
					id="ai-usage-chart-metric"
					value={metric()}
					onChange={(value) => {
						if (isAiUsageChartMetric(value)) {
							setMetric(value);
						}
					}}
					name="ai-usage-chart-metric"
					options={metricOptions()}
					label={T()("ai.usage.charts.metric")}
				/>
				<Select
					class="@lg/usage:col-span-2 @min-[49rem]/usage:col-span-1"
					id="ai-usage-chart-feature"
					value={featureKey()}
					onChange={(value) => {
						setFeatureKey(
							typeof value === "string" && value.length > 0
								? value
								: allFeaturesValue,
						);
					}}
					name="ai-usage-chart-feature"
					options={featureOptions()}
					label={T()("ai.usage.feature")}
					clearable={featureKey() !== allFeaturesValue}
				/>
				<div class="@min-[19rem]/usage:col-span-2 @min-[49rem]/usage:col-span-1">
					<DrawerSelectInput
						id="ai-usage-chart-user"
						label={T()("common.user")}
						placeholder={T()("ai.usage.charts.users.all")}
						open={userPickerOpen()}
						onOpen={() => setUserPickerOpen(true)}
						value={helpers.formatUserName(user(), "name")}
						icon={
							<Show when={user()}>
								{(selected) => (
									<UserDisplay user={selected()} variant="icon" size="xs" />
								)}
							</Show>
						}
						clearLabel={T()("ai.usage.charts.users.clear")}
						onClear={() => setUser(undefined)}
					/>
					<UserSelectDrawer
						state={{
							open: userPickerOpen(),
							setOpen: setUserPickerOpen,
							multiple: false,
							selected: selectedUsers().map((selected) => selected.id),
							selectedRefs: selectedUsers(),
						}}
						callbacks={{
							onSelect: (selection) => {
								setUser(
									selection.refs.find((ref) => ref.id === selection.value[0]),
								);
							},
						}}
					/>
				</div>
				<Input
					id="ai-usage-chart-start-date"
					value={startDate()}
					onChange={setStartDate}
					max={endDate() || undefined}
					aria-invalid={!startDate() ? "true" : undefined}
					type="date"
					class="@lg/usage:col-span-3 @min-[49rem]/usage:col-span-1"
					aria-describedby={
						dateError() ? "ai-usage-chart-dates-error" : undefined
					}
					name="ai-usage-chart-start-date"
					label={T()("common.from")}
				/>
				<Input
					id="ai-usage-chart-end-date"
					value={endDate()}
					onChange={setEndDate}
					min={startDate() || undefined}
					aria-invalid={
						!endDate() || startDate() > endDate() ? "true" : undefined
					}
					type="date"
					class="@lg/usage:col-span-3 @min-[49rem]/usage:col-span-1"
					aria-describedby={
						dateError() ? "ai-usage-chart-dates-error" : undefined
					}
					name="ai-usage-chart-end-date"
					label={T()("common.to")}
				/>
			</div>
			<Show
				when={!dateError()}
				fallback={
					<div id="ai-usage-chart-dates-error">
						<ErrorMessage theme="basic" message={dateError()} />
					</div>
				}
			>
				<InfoRow.Content padding="none">
					<QueryBoundary
						appearance="contained"
						loading={usageChart.isLoading}
						error={usageChart.isLoadingError}
						onRetry={() => void usageChart.refetch()}
						loadingFallback={
							<div class="p-4">
								<span class="skeleton block h-64 w-full" />
							</div>
						}
					>
						<Show when={usageChart.data?.data}>
							{(data) => <UsageFigure data={data()} />}
						</Show>
					</QueryBoundary>
				</InfoRow.Content>
			</Show>
		</div>
	);
};
