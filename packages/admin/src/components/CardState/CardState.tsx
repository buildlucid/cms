import type { JSX } from "@solidjs/web";
import classnames from "classnames";
import { type Component, Show } from "solid-js";

export type CardStateVariant = "neutral" | "danger";

export interface CardStateProps {
	/** @default "neutral" */
	variant?: CardStateVariant;
	/** Shown in a round tile above the title, such as the icon the card's rows use. */
	icon?: JSX.Element;
	title: string;
	description?: string;
	/** Shown under the description, such as a button to try again. */
	action?: JSX.Element;
	class?: string;
}

/**
 * A centered empty or error state that fills a card in place of its content. It's taller than a `StateNote`, for cards
 * with no heading above their content.
 *
 * @example
 * ```tsx
 * import { CardState } from "@lucidcms/admin/components";
 * import { useTranslation } from "@lucidcms/admin/hooks";
 *
 * const { t } = useTranslation();
 *
 * return (
 * 	<CardState
 * 		title={t("redirects.empty.title")}
 * 		description={t("redirects.empty.description")}
 * 	/>
 * );
 * ```
 */
const CardState: Component<CardStateProps> = (props) => {
	// ----------------------------------------
	// Render
	return (
		<div
			data-card-state
			role={props.variant === "danger" ? "alert" : undefined}
			class={classnames(
				"flex flex-col items-center px-4 py-6 sm:px-5 sm:py-10 text-center text-pretty wrap-anywhere",
				props.class,
			)}
		>
			<Show when={props.icon}>
				{(icon) => (
					<span
						aria-hidden="true"
						class={classnames(
							"mb-2 flex size-9 sm:mb-3 sm:size-10 items-center justify-center rounded-full border [&_svg]:size-4",
							{
								"border-border bg-input text-icon": props.variant !== "danger",
								"border-danger-low-border bg-danger-low text-danger-low-foreground":
									props.variant === "danger",
							},
						)}
					>
						{icon()}
					</span>
				)}
			</Show>
			<h3 class="text-sm font-medium">{props.title}</h3>
			<Show when={props.description}>
				<p class="mt-1 max-w-sm text-sm">{props.description}</p>
			</Show>
			<Show when={props.action}>
				{(action) => (
					<div class="mt-4 flex flex-wrap items-center justify-center gap-2">
						{action()}
					</div>
				)}
			</Show>
		</div>
	);
};

export default CardState;
