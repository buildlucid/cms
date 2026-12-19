import { dynamic, type JSX } from "@solidjs/web";
import classnames from "classnames";
import { type Component, Show } from "solid-js";

export interface SectionHeadingProps {
	title: string;
	description?: string;
	/** @default 2 */
	level?: 2 | 3 | 4;
	actions?: JSX.Element;
	class?: string;
}

/**
 * A heading for a section of a page, with an optional description and actions.
 *
 * @example
 * ```tsx
 * import { SectionHeading } from "@lucidcms/admin/components";
 * import { useTranslation } from "@lucidcms/admin/hooks";
 *
 * const { t } = useTranslation();
 *
 * return (
 * 	<SectionHeading
 * 		title={t("social.title")}
 * 		description={t("social.description")}
 * 	/>
 * );
 * ```
 */
const SectionHeading: Component<SectionHeadingProps> = (props) => {
	// ----------------------------------------
	// Memos
	const Heading = dynamic(() => `h${props.level ?? 2}`);

	// ----------------------------------------
	// Render
	return (
		<div
			data-section-heading
			class={classnames(
				"flex items-start justify-between gap-3 first:mt-0",
				(props.level ?? 2) === 2 ? "mt-6 mb-4" : "mt-3 mb-2",
				props.class,
			)}
		>
			<div class="flex min-w-0 flex-1 flex-col">
				<Heading
					class={
						(props.level ?? 2) === 2
							? "text-sm font-medium"
							: "text-sm font-medium text-subtitle"
					}
				>
					{props.title}
				</Heading>
				<Show when={props.description}>
					<p class="mt-1 max-w-2xl text-sm text-muted">{props.description}</p>
				</Show>
			</div>
			<Show when={props.actions}>{(actions) => <div>{actions()}</div>}</Show>
		</div>
	);
};

export default SectionHeading;
