import {
	DocumentSidebarSection,
	QueryBoundary,
} from "@lucidcms/admin/components";
import { useTranslation, useQuery } from "@lucidcms/admin/hooks";
import { request } from "@lucidcms/admin/services";
import type { SlotComponent } from "@lucidcms/admin/types";
import { TbOutlineMail } from "solid-icons/tb";
import { For } from "solid-js";
import { routes } from "../../../constants.js";
import parsePluginEmails from "../../utils/parse-plugin-emails.js";
import type pluginEmailsConfig from "./config.js";

/**
 * Tells editors who every form's submissions are also emailed to, so nobody adds a recipient the
 * config already covers.
 */
const PluginEmails: SlotComponent<ReturnType<typeof pluginEmailsConfig>> = (
	props,
) => {
	// ----------------------------------
	// State & Hooks
	const { t } = useTranslation();

	// ----------------------------------
	// Queries
	const emails = useQuery(() => ({
		queryKey: ["plugin.forms.emails"],
		queryFn: () => request({ url: routes.emails, parse: parsePluginEmails }),
	}));

	// ----------------------------------
	// Render
	return (
		<DocumentSidebarSection
			title={t("plugin.forms.plugin.emails.title")}
			icon={<TbOutlineMail />}
			preferenceKey={props.preferenceKey}
		>
			<p class="mb-3 text-xs text-muted">
				{t("plugin.forms.plugin.emails.description")}
			</p>
			<QueryBoundary
				appearance="inline"
				loading={emails.isLoading}
				loadingFallback={<span class="skeleton block h-4" />}
				error={emails.isLoadingError}
				onRetry={() => void emails.refetch()}
			>
				<ul
					class="space-y-1 text-xs text-body"
					data-testid="form-plugin-emails"
				>
					<For each={emails.data?.recipients}>
						{(recipient) => <li class="wrap-anywhere">{recipient}</li>}
					</For>
				</ul>
			</QueryBoundary>
		</DocumentSidebarSection>
	);
};

export default PluginEmails;
