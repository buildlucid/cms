import type { Collection, InternalCollectionDocument } from "@types";
import { TbOutlineWorld } from "solid-icons/tb";
import { type Component, createMemo, For, Show } from "solid-js";
import DocumentSidebarSection from "@/components/DocumentSidebarSection/DocumentSidebarSection";
import Pill from "@/components/Pill/Pill";
import T from "@/translations";
import {
	documentEnvironmentStatusVariants,
	getDocumentEnvironmentStatus,
	getDocumentEnvironmentStatusLabel,
} from "@/utils/document-environment-status";
import helpers from "@/utils/helpers";

/** Shows each environment against the latest saved content. Published versions can open alongside the editor. */
export const Publishing: Component<{
	collection?: Collection;
	document?: InternalCollectionDocument;
	latestContentId?: string;
	onCompare?: (key: string) => void;
}> = (props) => {
	// ----------------------------------------
	// Memos
	const environments = createMemo(
		() => props.collection?.publishing.environments ?? [],
	);

	// ----------------------------------------
	// Render
	return (
		<Show when={environments().length > 0}>
			<DocumentSidebarSection
				title={T()("builder.publishing")}
				icon={<TbOutlineWorld />}
				preferenceKey="pageBuilder.sidebar.publishing"
			>
				<div class="flex flex-col gap-1">
					<For each={environments()}>
						{(environment) => {
							const status = createMemo(() =>
								getDocumentEnvironmentStatus({
									versions: props.document?.versions,
									environmentKey: environment.key,
									latestContentId: props.latestContentId,
								}),
							);
							const label = () =>
								helpers.getLocaleValue({
									value: environment.label,
									fallback: environment.key,
								});
							const content = () => (
								<>
									<span class="min-w-0 truncate">{label()}</span>
									<Pill
										dot
										variant={documentEnvironmentStatusVariants[status()]}
									>
										{getDocumentEnvironmentStatusLabel(status())}
									</Pill>
								</>
							);
							return (
								<Show
									when={props.onCompare && status() !== "unpublished"}
									fallback={
										<div class="flex min-h-8 items-center justify-between gap-3 text-sm text-subtitle">
											{content()}
										</div>
									}
								>
									<button
										type="button"
										aria-label={T()("builder.compare.environment", {
											environment: label(),
											status: getDocumentEnvironmentStatusLabel(status()),
										})}
										class="-mx-2 flex min-h-8 items-center justify-between gap-3 rounded-md px-2 text-start text-sm text-subtitle transition-colors hover:bg-card-hover hover:text-title focus-ring"
										onClick={() => props.onCompare?.(environment.key)}
									>
										{content()}
									</button>
								</Show>
							);
						}}
					</For>
				</div>
			</DocumentSidebarSection>
		</Show>
	);
};
