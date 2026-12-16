import { Collapsible } from "@kobalte/core/collapsible";
import type { JSX } from "@solidjs/web";
import type { AgentRef, UserRef } from "@types";
import classNames from "classnames";
import {
	TbOutlineAlertTriangle,
	TbOutlineChevronRight,
	TbOutlineFileText,
	TbOutlineHistory,
	TbOutlineInfoCircle,
	TbOutlineSend,
	TbOutlineStack2,
	TbOutlineUser,
} from "solid-icons/tb";
import {
	type Component,
	createMemo,
	lazy,
	Match,
	Show,
	Loading,
	Switch,
} from "solid-js";
import ActorDisplay from "@/components/ActorDisplay/ActorDisplay";
import Button from "@/components/Button/Button";
import Copy from "@/components/Copy/Copy";
import DateText from "@/components/DateText/DateText";
import DetailsList from "@/components/DetailsList/DetailsList";
import Link from "@/components/Link/Link";
import MissingValue from "@/components/MissingValue/MissingValue";
import Pill, { type PillProps } from "@/components/Pill/Pill";
import QueryBoundary from "@/components/QueryBoundary/QueryBoundary";
import RequestCompactList from "@/components/RequestCompactList/RequestCompactList";
import StateNote from "@/components/StateNote/StateNote";
import type {
	RetentionInfo,
	TimelineItem,
	UseDocumentHistoryState,
} from "@/hooks/useDocumentHistoryState/useDocumentHistoryState";
import useUserPreference from "@/hooks/useUserPreference/useUserPreference";
import userPreferencesStore, {
	type SectionPreferenceKey,
} from "@/store/userPreferencesStore/userPreferencesStore";
import T from "@/translations";
import { getDocumentRoute } from "@/utils/route-helpers";

const JsonPreview = lazy(() => import("@/components/JsonPreview/JsonPreview"));

const getRetentionVariant = (
	state: RetentionInfo["state"],
): PillProps["variant"] => {
	switch (state) {
		case "protected":
			return "neutral";
		case "retained":
			return "outline";
		case "expiring":
			return "warning-subtle";
		case "expired":
			return "danger-subtle";
		case "unknown":
			return "neutral";
	}
};

const TimelineDetails: Component<{
	item: TimelineItem;
	state: UseDocumentHistoryState;
}> = (props) => {
	// ----------------------------------------
	// State & Hooks
	const { selectedVersionDocumentQuery: versionQuery, requestsQuery } =
		props.state;

	// ----------------------------------------
	// Memos
	const viewHref = createMemo(() =>
		getDocumentRoute("edit", {
			collectionKey: props.state.collectionKey(),
			documentId: props.state.documentId(),
			version: props.item.version,
			versionId: props.item.id,
		}),
	);
	const selectedDocument = props.state.selectedVersionDocument;
	const brickCount = (type: "builder" | "fixed" | "embedded") =>
		selectedDocument()?.bricks?.filter((brick) => brick.type === type).length ??
		props.item.bricks?.[type]?.length ??
		0;
	const fieldCount = createMemo(() => selectedDocument()?.fields?.length ?? 0);
	const requests = createMemo(() => requestsQuery.data?.data ?? []);

	// ----------------------------------
	// Render
	return (
		<aside class="@container/details min-w-0 space-y-4">
			<section class="rounded-lg border border-border bg-card p-4">
				<div class="flex flex-wrap items-center gap-2">
					<h2 class="me-auto wrap-anywhere">
						{props.state.itemTitle(props.item)}
					</h2>
					<VersionStatusPills item={props.item} />
				</div>

				<div
					class={classNames("mt-4 grid gap-2", {
						"@sm/details:grid-cols-2": props.item.type === "revision",
					})}
				>
					<Link variant="outline" size="sm" href={viewHref()} class="w-full">
						{props.item.type === "latest"
							? T()("common.edit")
							: T()("common.view")}
					</Link>
					<Show when={props.item.type === "revision"}>
						<Button
							type="button"
							variant="secondary"
							size="sm"
							class="w-full"
							loading={props.state.restoreRevision.action.isPending}
							disabled={props.state.document()?.isDeleted}
							permission={props.state.restorePermission()}
							onClick={props.state.handleRestoreRevision}
						>
							{T()("documents.revisions.restore.to.latest.action")}
						</Button>
					</Show>
				</div>
			</section>

			<InspectorSection
				title={T()("common.version.details")}
				icon={<TbOutlineInfoCircle size={14} />}
				preferenceKey="history.inspector.versionDetails"
			>
				<DetailsList
					layout="columns"
					padding="sm"
					items={[
						{
							label: T()("common.type"),
							value: <VersionType item={props.item} />,
						},
						{
							label: T()("common.version.id"),
							value: `#${props.item.id}`,
							show:
								props.item.type === "latest" ||
								props.item.type === "environment",
						},
						{
							label: T()("common.created.at"),
							value: <DateText date={props.item.createdAt} includeTime />,
						},
						{
							label: T()("common.updated.at"),
							value: <DateText date={props.item.updatedAt} includeTime />,
							show:
								props.item.type === "latest" && props.item.updatedAt !== null,
						},
						{
							label: T()("common.created.by"),
							value: (
								<AuthorDisplay
									user={props.state.selectedCreatedByUser()}
									agent={props.state.selectedCreatedByAgent()}
									fallbackId={props.item.createdBy}
								/>
							),
						},
						{
							label: T()("common.promoted.from"),
							value: `#${props.item.promotedFrom}`,
							show: props.item.promotedFrom !== null,
						},
						{
							label: T()("common.content.id"),
							stacked: true,
							value: (
								<Show when={props.item.contentId} fallback={<MissingValue />}>
									{(contentId) => <Copy.Button value={contentId()} />}
								</Show>
							),
						},
					]}
				/>
			</InspectorSection>

			<InspectorSection
				title={T()("common.content.summary")}
				icon={<TbOutlineStack2 size={14} />}
				preferenceKey="history.inspector.contentSummary"
			>
				<QueryBoundary
					appearance="inline"
					loading={versionQuery.isLoading}
					error={versionQuery.isLoadingError}
					onRetry={() => versionQuery.refetch()}
					loadingFallback={
						<div class="grid grid-cols-2 gap-2 @md/details:grid-cols-4">
							<span class="h-16 skeleton" />
							<span class="h-16 skeleton" />
							<span class="h-16 skeleton" />
							<span class="h-16 skeleton" />
						</div>
					}
				>
					<div class="grid grid-cols-2 gap-2 @md/details:grid-cols-4">
						<Metric
							label={T()("common.bricks")}
							value={brickCount("builder")}
						/>
						<Metric
							label={T()("builder.bricks.fixed")}
							value={brickCount("fixed")}
						/>
						<Metric
							label={T()("builder.bricks.embedded")}
							value={brickCount("embedded")}
						/>
						<Metric label={T()("common.fields")} value={fieldCount()} />
					</div>
				</QueryBoundary>
			</InspectorSection>

			<Show when={props.item.type === "revision"}>
				<InspectorSection
					title={T()("documents.revisions.retention.title")}
					icon={<TbOutlineHistory size={14} />}
					preferenceKey="history.inspector.revisionRetention"
				>
					<div class="min-w-0">
						<div class="flex flex-wrap items-center gap-2">
							<Pill
								variant={getRetentionVariant(
									props.state.selectedRetention().state,
								)}
							>
								{props.state.selectedRetention().label}
							</Pill>
							<Show when={props.state.selectedRetention().expiresAt}>
								{(expiresAt) => (
									<span class="text-xs text-body">
										{T()("documents.revisions.retention.cleanup.after")}{" "}
										<DateText date={expiresAt()} />
									</span>
								)}
							</Show>
						</div>
						<p class="mt-2 text-sm text-body">
							{props.state.selectedRetention().description}
						</p>
					</div>
				</InspectorSection>
			</Show>

			<Show when={props.item.type === "environment"}>
				<InspectorSection
					title={T()("documents.request.activity")}
					icon={<TbOutlineSend size={14} />}
					meta={requestsQuery.data?.data.length}
					preferenceKey="history.inspector.requestActivity"
				>
					<QueryBoundary
						appearance="inline"
						loading={requestsQuery.isLoading}
						error={requestsQuery.isLoadingError}
						onRetry={() => requestsQuery.refetch()}
						empty={requests().length === 0}
						emptyFallback={
							<StateNote>{T()("empty.states.request.activity")}</StateNote>
						}
					>
						<RequestCompactList requests={requests()} />
					</QueryBoundary>
				</InspectorSection>
			</Show>

			<InspectorSection
				title={T()("common.document.payload")}
				icon={<TbOutlineFileText size={14} />}
				preferenceKey="history.inspector.documentPayload"
			>
				<QueryBoundary
					appearance="inline"
					loading={versionQuery.isLoading}
					error={versionQuery.isLoadingError}
					onRetry={() => versionQuery.refetch()}
					loadingFallback={<span class="block h-56 rounded-md skeleton" />}
				>
					<Show when={selectedDocument()}>
						{(document) => (
							<Loading
								fallback={<span class="block h-56 rounded-md skeleton" />}
							>
								<JsonPreview json={document()} />
							</Loading>
						)}
					</Show>
				</QueryBoundary>
			</InspectorSection>
		</aside>
	);
};

const InspectorSection: Component<{
	title: string;
	icon: JSX.Element;
	preferenceKey: SectionPreferenceKey;
	children: JSX.Element;
	meta?: number;
}> = (props) => {
	// ----------------------------------
	// State
	const [open, setOpen] = useUserPreference({
		value: () => userPreferencesStore.getSectionOpen(props.preferenceKey),
		setValue: (value) =>
			userPreferencesStore.setSectionOpen(props.preferenceKey, value),
		defaultValue: true,
	});

	// ----------------------------------
	// Render
	return (
		<Collapsible open={open()} onOpenChange={setOpen}>
			<section class="rounded-lg border border-border bg-card p-4">
				<h3>
					<Collapsible.Trigger class="group flex min-h-8 w-full items-center justify-between gap-3 rounded-md text-start focus-ring pointer-coarse:min-h-10">
						<span class="flex min-w-0 items-center gap-2 text-title">
							<span class="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-input text-body">
								{props.icon}
							</span>
							<span class="text-sm font-medium wrap-anywhere">
								{props.title}
							</span>
						</span>
						<span class="flex shrink-0 items-center gap-2">
							<Show when={props.meta !== undefined}>
								<Pill variant="outline">{props.meta}</Pill>
							</Show>
							<TbOutlineChevronRight
								size={12}
								class={classNames("shrink-0 text-body", {
									"rotate-90": open(),
								})}
							/>
						</span>
					</Collapsible.Trigger>
				</h3>
				<Collapsible.Content class="collapsible-content">
					<div class="pt-3">{props.children}</div>
				</Collapsible.Content>
			</section>
		</Collapsible>
	);
};

const Metric: Component<{
	label: string;
	value: number;
}> = (props) => {
	// ----------------------------------------
	// Render
	return (
		<div class="min-w-0 rounded-md border border-border bg-input/50 px-3 py-2">
			<p class="text-base font-semibold tabular-nums text-title">
				{props.value}
			</p>
			<p class="mt-0.5 text-xs text-body wrap-anywhere">{props.label}</p>
		</div>
	);
};

const AuthorDisplay: Component<{
	user?: UserRef;
	agent?: AgentRef;
	fallbackId: number | null;
}> = (props) => {
	// ----------------------------------------
	// Render
	return (
		<Show
			when={props.user || props.agent}
			fallback={
				<span class="inline-flex items-center gap-2">
					<TbOutlineUser size={12} />
					{props.fallbackId ? `#${props.fallbackId}` : <MissingValue />}
				</span>
			}
		>
			<ActorDisplay user={props.user} agent={props.agent} />
		</Show>
	);
};

const VersionType: Component<{
	item: TimelineItem;
}> = (props) => {
	// ----------------------------------------
	// Render
	return (
		<Switch>
			<Match when={props.item.type === "latest"}>
				{T()("common.status.latest")}
			</Match>
			<Match when={props.item.type === "environment"}>
				{T()("common.environment")}
			</Match>
			<Match when={props.item.type === "revision"}>
				{T()("common.revision")}
			</Match>
			<Match when={props.item.type === "snapshot"}>
				{T()("common.snapshot")}
			</Match>
		</Switch>
	);
};

const VersionStatusPills: Component<{
	item: TimelineItem;
}> = (props) => {
	// ----------------------------------------
	// Render
	return (
		<>
			<Switch>
				<Match when={props.item.type === "latest"}>
					<Pill variant="primary-subtle">{T()("common.current.version")}</Pill>
				</Match>
				<Match when={props.item.type === "revision"}>
					<Pill variant="info-subtle">{T()("common.saved.revision")}</Pill>
				</Match>
				<Match when={props.item.type === "snapshot"}>
					<Pill variant="info-subtle">{T()("common.snapshot")}</Pill>
				</Match>
				<Match
					when={props.item.type === "environment" && props.item.isPublished}
				>
					<Pill variant="secondary">{T()("common.status.published")}</Pill>
				</Match>
			</Switch>
			<Show when={props.item.type === "environment"}>
				<Show
					when={props.item.inSyncWithPromotedFrom}
					fallback={
						<Pill variant="warning-subtle">
							{T()("common.status.out.of.sync")}
						</Pill>
					}
				>
					<Pill variant="success-subtle">{T()("common.status.in.sync")}</Pill>
				</Show>
			</Show>
			<Show
				when={
					props.item.type === "environment" && props.item.promotedFromLatest
				}
			>
				<Pill variant="outline">{T()("common.from.latest")}</Pill>
			</Show>
			<Show
				when={
					props.item.type === "environment" &&
					!props.item.promotedFromLatest &&
					props.item.promotedFrom
				}
			>
				<Pill variant="warning-subtle">
					<TbOutlineAlertTriangle size={10} aria-hidden="true" />
					{T()("common.status.not.latest")}
				</Pill>
			</Show>
		</>
	);
};

export default TimelineDetails;
