import type { AiUsageChartMetric } from "@types";
import {
	TbOutlineAdjustmentsHorizontal,
	TbOutlineCalendar,
	TbOutlineChevronDown,
	TbOutlineRotate,
} from "solid-icons/tb";
import {
	type Component,
	createMemo,
	createSignal,
	For,
	Repeat,
	Show,
} from "solid-js";
import Button from "@/components/Button/Button";
import DrawerSelectInput from "@/components/DrawerSelectInput/DrawerSelectInput";
import ErrorMessage from "@/components/ErrorMessage/ErrorMessage";
import InfoRow from "@/components/InfoRow/InfoRow";
import Input from "@/components/Input/Input";
import Menu from "@/components/Menu/Menu";
import QueryBoundary from "@/components/QueryBoundary/QueryBoundary";
import Select from "@/components/Select/Select";
import UserDisplay from "@/components/UserDisplay/UserDisplay";
import UserSelectDrawer from "@/components/UserSelectDrawer/UserSelectDrawer";
import api from "@/services/api";
import T from "@/translations";
import {
	aiUsageChartMetrics,
	getAiUsageFeatureOptions,
	getAiUsageFeatureLabel,
	getAiUsageChartDates,
} from "@/utils/ai-usage";
import helpers from "@/utils/helpers";
import type { UserRelationRef } from "@/utils/relation-field-helpers";
import UsageFigure from "./parts/UsageFigure";

const defaultPeriod = 14;
const periods = [7, defaultPeriod, 30, 90, "custom"] as const;
type Period = (typeof periods)[number];

const defaultMetric: AiUsageChartMetric = "credits";
const allFeaturesValue = "__all-features";

const periodLabel = (period: Period) =>
	period === "custom"
		? T()("ai.usage.charts.custom")
		: T()("ai.usage.charts.last.days", { days: period });

export const AiUsageChart: Component = () => {
	// ----------------------------------
	// State & Hooks
	let filterButton: HTMLButtonElement | undefined;
	const defaultDates = getAiUsageChartDates(defaultPeriod);
	const [period, setPeriod] = createSignal<Period>(defaultPeriod);
	const [filtersOpen, setFiltersOpen] = createSignal(false);
	const [metric, setMetric] = createSignal<AiUsageChartMetric>(defaultMetric);
	const [featureKey, setFeatureKey] = createSignal<string>(allFeaturesValue);
	const [startDate, setStartDate] = createSignal(defaultDates.startDate);
	const [endDate, setEndDate] = createSignal(defaultDates.endDate);
	const [user, setUser] = createSignal<UserRelationRef>();
	const [userPickerOpen, setUserPickerOpen] = createSignal(false);

	// ----------------------------------
	// Queries & Mutations
	const dateError = createMemo(() => {
		if (!startDate() || !endDate()) {
			return T()("ai.usage.charts.dates.required");
		}
		if (startDate() > endDate()) return T()("ai.usage.charts.dates.invalid");
	});
	const usageChart = api.ai.useGetUsageChart({
		queryParams: {
			dimension: () => "day",
			metrics: () => aiUsageChartMetrics,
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
	const filterSummary = createMemo(() =>
		[
			featureKey() !== allFeaturesValue && getAiUsageFeatureLabel(featureKey()),
			user() && helpers.formatUserName(user(), "name"),
		]
			.filter(Boolean)
			.join(" · "),
	);

	// ----------------------------------------
	// Functions
	const changePeriod = (value: Period) => {
		setPeriod(value);
		if (value === "custom") return;
		const dates = getAiUsageChartDates(value);
		setStartDate(dates.startDate);
		setEndDate(dates.endDate);
	};
	const reset = () => {
		filterButton?.focus({ preventScroll: true });
		changePeriod(defaultPeriod);
		setFeatureKey(allFeaturesValue);
		setUser(undefined);
	};

	// ----------------------------------------
	// Render
	return (
		<InfoRow.Content padding="none">
			<div class="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 border-b border-line px-2 py-2 @xl/setting-card:px-3">
				<Menu.Root>
					<Menu.Trigger
						class="listing-control hover:bg-card-hover"
						aria-label={`${T()("ai.usage.charts.period")}, ${periodLabel(period())}`}
					>
						<TbOutlineCalendar size={15} class="text-icon" aria-hidden="true" />
						{periodLabel(period())}
						<TbOutlineChevronDown
							size={13}
							class="text-icon"
							aria-hidden="true"
						/>
					</Menu.Trigger>
					<Menu.Content>
						<For each={periods}>
							{(option) => (
								<Menu.Item
									selected={period() === option}
									onSelect={() => changePeriod(option)}
								>
									{periodLabel(option)}
								</Menu.Item>
							)}
						</For>
					</Menu.Content>
				</Menu.Root>
				<Show when={!filtersOpen() && filterSummary()}>
					<p class="order-last w-full px-2 pb-1 text-ui text-muted wrap-anywhere @lg/setting-card:order-none @lg/setting-card:w-auto @lg/setting-card:flex-1 @lg/setting-card:py-0 @lg/setting-card:text-end">
						{filterSummary()}
					</p>
				</Show>
				<div class="ms-auto flex items-center gap-1">
					<Show when={period() !== defaultPeriod || filterSummary()}>
						<Button
							variant="ghost"
							shape="square"
							size="sm"
							tooltip={T()("actions.reset.filters")}
							onClick={reset}
						>
							<TbOutlineRotate size={15} />
						</Button>
					</Show>
					<button
						type="button"
						ref={filterButton}
						class="listing-control hover:bg-card-hover aria-expanded:bg-primary-low"
						aria-expanded={filtersOpen() ? "true" : "false"}
						onClick={() => setFiltersOpen(!filtersOpen())}
					>
						<TbOutlineAdjustmentsHorizontal size={15} aria-hidden="true" />
						{T()("ai.usage.charts.filters")}
					</button>
				</div>
			</div>
			<Show when={period() === "custom" || filtersOpen()}>
				<div class="grid min-w-0 gap-3 p-4 border-b border-line @min-[21rem]/setting-card:grid-cols-2 @xl/setting-card:px-5 @3xl/setting-card:grid-flow-col @3xl/setting-card:auto-cols-fr">
					<Show when={period() === "custom"}>
						<Input
							id="ai-usage-chart-start-date"
							value={startDate()}
							onChange={setStartDate}
							max={endDate() || undefined}
							aria-invalid={!startDate() ? "true" : undefined}
							type="date"
							class="min-w-0"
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
							class="min-w-0"
							aria-describedby={
								dateError() ? "ai-usage-chart-dates-error" : undefined
							}
							name="ai-usage-chart-end-date"
							label={T()("common.to")}
						/>
					</Show>
					<Show when={filtersOpen()}>
						<Select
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
						<div class="min-w-0">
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
											selection.refs.find(
												(ref) => ref.id === selection.value[0],
											),
										);
									},
								}}
							/>
						</div>
					</Show>
				</div>
			</Show>
			<Show
				when={!dateError()}
				fallback={
					<div class="px-4 py-3" id="ai-usage-chart-dates-error">
						<ErrorMessage theme="basic" message={dateError()} />
					</div>
				}
			>
				<QueryBoundary
					appearance="contained"
					loading={usageChart.isLoading}
					error={usageChart.isLoadingError}
					onRetry={() => void usageChart.refetch()}
					loadingFallback={
						<>
							<div class="grid grid-cols-3 divide-x divide-line border-b border-line">
								<Repeat count={aiUsageChartMetrics.length}>
									{() => (
										<div class="flex flex-col gap-1 px-2.5 py-3 @sm/setting-card:px-4 @xl/setting-card:px-5 @xl/setting-card:py-4">
											<span class="skeleton h-4 w-14 max-w-full" />
											<span class="skeleton h-5 w-24 max-w-full @sm/setting-card:h-7" />
										</div>
									)}
								</Repeat>
							</div>
							<div class="p-4 @xl/setting-card:p-5">
								<span class="skeleton block h-52 w-full @lg/setting-card:h-64" />
							</div>
							<div class="border-t border-line px-4 py-3 @xl/setting-card:px-5">
								<span class="skeleton block h-4 w-24" />
							</div>
						</>
					}
				>
					<Show when={usageChart.data?.data}>
						{(data) => (
							<UsageFigure
								data={data()}
								metric={metric()}
								onMetricChange={setMetric}
							/>
						)}
					</Show>
				</QueryBoundary>
			</Show>
		</InfoRow.Content>
	);
};
