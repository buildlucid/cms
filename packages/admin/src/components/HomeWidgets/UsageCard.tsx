import { type Component, Show } from "solid-js";
import HomeCard from "@/components/HomeCard/HomeCard";
import ProgressBar, {
	type ProgressBarVariant,
} from "@/components/ProgressBar/ProgressBar";
import QueryBoundary from "@/components/QueryBoundary/QueryBoundary";

/** A usage total on Home. Only a finite allowance has a meter. */
const UsageCard: Component<{
	title: string;
	href: string;
	loading: boolean;
	onRetry: () => void;
	value: string | undefined;
	unit?: string;
	fallback: string;
	meter?: {
		percent: number;
		variant: ProgressBarVariant;
		start: string;
		end: string;
	};
}> = (props) => {
	// ----------------------------------------
	// Render
	return (
		<HomeCard title={props.title} href={props.href} padding="md">
			<QueryBoundary
				appearance="inline"
				loading={props.loading}
				loadingFallback={
					<>
						<span class="skeleton mb-3 block h-7 w-24" />
						<span class="skeleton block h-4 w-1/2" />
					</>
				}
				error={props.value === undefined}
				onRetry={props.onRetry}
			>
				<div class="flex flex-col gap-2">
					<p class="flex flex-wrap items-baseline gap-x-1.5">
						<span class="text-2xl font-semibold tracking-tight tabular-nums wrap-anywhere text-title">
							{props.value}
						</span>
						<Show when={props.unit}>
							<span class="text-sm text-muted">{props.unit}</span>
						</Show>
					</p>
					<Show
						when={props.meter}
						fallback={<p class="text-ui text-muted">{props.fallback}</p>}
					>
						{(meter) => (
							<ProgressBar
								aria-label={props.title}
								value={meter().percent}
								size="sm"
								variant={meter().variant}
								labels={{ start: meter().start, end: meter().end }}
							/>
						)}
					</Show>
				</div>
			</QueryBoundary>
		</HomeCard>
	);
};

export default UsageCard;
