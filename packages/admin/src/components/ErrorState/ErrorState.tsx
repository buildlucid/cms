import { TbOutlineAlertTriangle } from "solid-icons/tb";
import type { Component } from "solid-js";
import PageState, {
	type PageStateProps,
} from "@/components/PageState/PageState";
import T from "@/translations";

export interface ErrorStateProps extends PageStateProps {
	/** @default "Something went wrong" */
	title?: string;
}

/**
 * Displays an error message with optional recovery actions.
 *
 * @example
 * ```tsx
 * import { Button, ErrorState } from "@lucidcms/admin/components";
 * import { useTranslation } from "@lucidcms/admin/hooks";
 *
 * const { t } = useTranslation();
 *
 * return <ErrorState actions={<Button onClick={retry}>{t("common.try.again")}</Button>} />;
 * ```
 */
const ErrorState: Component<ErrorStateProps> = (props) => {
	// ----------------------------------------
	// Render
	return (
		<PageState
			{...props}
			variant="error"
			icon={props.icon ?? <TbOutlineAlertTriangle />}
			title={props.title ?? T()("errors.generic.title")}
			description={
				props.description ??
				(props.title ? undefined : T()("errors.generic.message"))
			}
		/>
	);
};

export default ErrorState;
