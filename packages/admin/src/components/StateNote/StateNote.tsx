import type { JSX } from "@solidjs/web";
import classnames from "classnames";
import { type Component, Show } from "solid-js";
import StatusIndicator from "@/components/StatusIndicator/StatusIndicator";

export type StateNoteVariant = "neutral" | "danger";

export interface StateNoteProps {
	/** @default "neutral" */
	variant?: StateNoteVariant;
	/** Shown at the end of the note, such as a small ghost button to try again. */
	action?: JSX.Element;
	class?: string;
	children: JSX.Element;
}

/**
 * A quiet one-line note for a card's empty or error state, in place of a full-size empty or error state.
 *
 * @example
 * ```tsx
 * import { Button, StateNote } from "@lucidcms/admin/components";
 * import { useTranslation } from "@lucidcms/admin/hooks";
 *
 * const { t } = useTranslation();
 *
 * return (
 * 	<StateNote
 * 		variant="danger"
 * 		action={<Button variant="ghost" size="xs" onClick={() => redirects.refetch()}>{t("common.try.again")}</Button>}
 * 	>
 * 		{t("redirects.load.failed")}
 * 	</StateNote>
 * );
 * ```
 */
const StateNote: Component<StateNoteProps> = (props) => {
	// ----------------------------------------
	// Render
	return (
		<div
			data-state-note
			role={props.variant === "danger" ? "alert" : undefined}
			class={classnames(
				"flex min-h-9 items-center gap-2.5 rounded-md px-3 py-1.5",
				{
					"bg-background-hover": props.variant !== "danger",
					"bg-danger-low": props.variant === "danger",
				},
				props.class,
			)}
		>
			<div class="flex min-w-0 grow items-start gap-2.5 text-sm">
				<span class="flex h-[1lh] shrink-0 items-center">
					<StatusIndicator
						variant={props.variant === "danger" ? "danger" : "neutral"}
						size="xs"
					/>
				</span>
				{/* sized here, as the base styles give every paragraph its own size and color */}
				<p
					class={classnames("min-w-0 text-sm wrap-anywhere", {
						"text-subtitle": props.variant === "danger",
					})}
				>
					{props.children}
				</p>
			</div>
			<Show when={props.action}>
				{(action) => (
					<div class="-my-1 -me-1.5 flex shrink-0 items-center gap-1">
						{action()}
					</div>
				)}
			</Show>
		</div>
	);
};

export default StateNote;
