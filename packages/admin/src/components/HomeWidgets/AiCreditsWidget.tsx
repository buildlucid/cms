import { type Component, createMemo } from "solid-js";
import type { HomeWidgetSize } from "@/components/HomeWidgets/types";
import useGetCredits from "@/services/api/ai/useGetCredits";
import T from "@/translations";
import {
	aiCreditsWarningPercent,
	aiUsageHref,
	formatAiCreditAmount,
	getCreditsPercentUsed,
} from "@/utils/ai-usage";
import dateHelpers from "@/utils/date-helpers";
import UsageCard from "./UsageCard";

const AiCreditsWidget: Component<{ size: HomeWidgetSize }> = () => {
	// ----------------------------------------
	// Queries
	//* Home is opened often, so a failed load shows here rather than as a toast
	const credits = useGetCredits({ displayErrorToast: false });

	// ----------------------------------------
	// Memos
	const data = createMemo(() => credits.data?.data);
	const resetLabel = createMemo(() => {
		const allowance = data()?.allowance;
		return allowance
			? T()("ai.credits.resets", {
					date: dateHelpers.formatDate(allowance.resetsAt),
				})
			: T()("ai.credits.allowance.none");
	});
	const meter = createMemo(() => {
		const allowance = data()?.allowance;
		if (!allowance || allowance.total <= 0) return undefined;
		const percent = getCreditsPercentUsed(allowance);
		return {
			percent,
			variant: percent >= aiCreditsWarningPercent ? "warning" : "primary",
			start: T()("home.widget.ai.credits.used", { percent }),
			end: resetLabel(),
		} as const;
	});

	// ----------------------------------------
	// Render
	return (
		<UsageCard
			title={T()("home.widget.ai.credits.label")}
			href={aiUsageHref}
			loading={credits.isLoading}
			onRetry={() => void credits.refetch()}
			value={formatAiCreditAmount(data()?.available)}
			unit={T()("ai.credits.unit", { count: data()?.available ?? 0 })}
			meter={meter()}
			fallback={resetLabel()}
		/>
	);
};

export default AiCreditsWidget;
