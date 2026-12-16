import { TbOutlineInbox } from "solid-icons/tb";
import type { Component } from "solid-js";
import PageState, {
	type PageStateProps,
} from "@/components/PageState/PageState";
import T from "@/translations";

export interface EmptyStateProps extends PageStateProps {
	/** @default "No entries" */
	title?: string;
}

/**
 * A message for when there is nothing to show, with optional actions.
 *
 * @example
 * ```tsx
 * import { Button, EmptyState } from "@lucidcms/admin/components";
 * import { useTranslation } from "@lucidcms/admin/hooks";
 *
 * const { t } = useTranslation();
 *
 * return (
 * 	<EmptyState
 * 		title={t("redirects.empty.title")}
 * 		description={t("redirects.empty.description")}
 * 		actions={<Button size="sm" onClick={openCreate}>{t("common.create")}</Button>}
 * 	/>
 * );
 * ```
 */
const EmptyState: Component<EmptyStateProps> = (props) => {
	// ----------------------------------------
	// Render
	return (
		<PageState
			{...props}
			variant="empty"
			icon={props.icon ?? <TbOutlineInbox />}
			title={props.title ?? T()("empty.states.entries.title")}
			description={
				props.description ??
				(props.title ? undefined : T()("empty.states.entries.description"))
			}
		/>
	);
};

export default EmptyState;
