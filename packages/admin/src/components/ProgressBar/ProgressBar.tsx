import classnames from "classnames";
import { type Component, createMemo, Show } from "solid-js";
import T from "@/translations";

export type ProgressBarVariant =
	| "primary"
	| "primary-subtle"
	| "secondary"
	| "success"
	| "success-subtle"
	| "danger"
	| "danger-subtle"
	| "warning"
	| "warning-subtle"
	| "neutral";

export type ProgressBarSize = "sm" | "md" | "lg";

export interface ProgressBarProps {
	/** A percentage from 0 to 100, or null when the total is unknown. */
	value: number | null;
	/** What is being measured. Defaults to the start label, then "Progress". */
	"aria-label"?: string;
	/**
	 * Color variants use the solid color. `-subtle` variants use a softer fill. `neutral` is gray, for bars
	 * that shouldn't compete with colored ones nearby.
	 * @default "primary"
	 */
	variant?: ProgressBarVariant;
	/** @default "lg" */
	size?: ProgressBarSize;
	/** Removes the rounded corners. */
	square?: boolean;
	/** Text shown under each end of the bar. Smaller with the `sm` size. */
	labels?: {
		start?: string;
		end?: string;
	};
	class?: string;
}

/**
 * A horizontal bar showing progress as a percentage.
 *
 * @example
 * ```tsx
 * import { ProgressBar } from "@lucidcms/admin/components";
 * import { useTranslation } from "@lucidcms/admin/hooks";
 *
 * const { t } = useTranslation();
 *
 * return (
 * 	<ProgressBar
 * 		value={uploaded()}
 * 		labels={{ start: t("common.uploading"), end: `${uploaded()}%` }}
 * 	/>
 * );
 * ```
 */
export const ProgressBar: Component<ProgressBarProps> = (props) => {
	// ----------------------------------------
	// Memos
	const progress = createMemo(() =>
		props.value === null ? undefined : Math.min(Math.max(props.value, 0), 100),
	);
	const variant = createMemo(() => props.variant ?? "primary");

	// ----------------------------------------
	// Render
	return (
		<div data-progress-bar class={props.class}>
			<div
				class={classnames(
					"w-full overflow-hidden bg-border forced-colors:outline",
					{
						"h-1": props.size === "sm",
						"h-2": props.size === "md",
						"h-3": props.size !== "sm" && props.size !== "md",
						"rounded-md": !props.square,
					},
				)}
				role="progressbar"
				aria-label={
					props["aria-label"] ?? props.labels?.start ?? T()("common.progress")
				}
				aria-valuenow={progress()}
				aria-valuemin="0"
				aria-valuemax="100"
			>
				<div
					class={classnames(
						"h-full bg-current motion-safe:transition-[width] forced-colors:bg-[Highlight]",
						{
							"rounded-md": !props.square,
							"motion-safe:animate-pulse": progress() === undefined,
							"text-primary": variant() === "primary",
							"text-primary/90": variant() === "primary-subtle",
							"text-secondary": variant() === "secondary",
							"text-success": variant() === "success",
							"text-success/85": variant() === "success-subtle",
							"text-danger": variant() === "danger",
							"text-danger/85": variant() === "danger-subtle",
							"text-warning": variant() === "warning",
							"text-warning/85": variant() === "warning-subtle",
							"text-subtitle": variant() === "neutral",
						},
					)}
					style={{
						width: `${progress() ?? 100}%`,
					}}
				/>
			</div>
			<Show when={props.labels}>
				<div
					class={classnames(
						"flex justify-between gap-3 tabular-nums wrap-anywhere",
						{
							"mt-1.5 text-xs": props.size === "sm",
							"mt-2.5 text-sm": props.size !== "sm",
						},
					)}
				>
					<span>{props.labels?.start}</span>
					<span class="text-end">{props.labels?.end}</span>
				</div>
			</Show>
		</div>
	);
};

export default ProgressBar;
