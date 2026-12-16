import { useNavigate } from "@solidjs/router";
import { TbOutlineAlertTriangle, TbOutlineArrowUp } from "solid-icons/tb";
import {
	type Component,
	createEffect,
	createMemo,
	For,
	Match,
	Show,
	Switch,
} from "solid-js";
import Button from "@/components/Button/Button";
import ErrorState from "@/components/ErrorState/ErrorState";
import { PageBuilderHeader } from "@/components/PageBuilderHeader/PageBuilderHeader";
import PageLayout from "@/components/PageLayout/PageLayout";
import RestoreRevisionModal from "@/components/RestoreRevisionModal/RestoreRevisionModal";
import Skeleton from "@/components/Skeleton/Skeleton";
import { useAgentScreen } from "@/hooks/useAgentScreen/useAgentScreen";
import {
	type TimelineItem,
	useDocumentHistoryState,
} from "@/hooks/useDocumentHistoryState/useDocumentHistoryState";
import { useDocumentHistoryUiState } from "@/hooks/useDocumentHistoryUiState/useDocumentHistoryUiState";
import { createDocumentLocalization } from "@/hooks/useDocumentLocalization/useDocumentLocalization";
import { usePageTitle } from "@/hooks/usePageTitle/usePageTitle";
import T from "@/translations";
import { screenLabel } from "@/utils/agent-screen";
import { getDocumentPreviewLabel } from "@/utils/document-table-helpers";
import { tabId } from "@/utils/tab-id";
import TimelineCard from "./parts/TimelineCard";
import TimelineDetails from "./parts/TimelineDetails";

const DocumentHistoryPage: Component = () => {
	// ----------------------------------
	// Hooks & State
	const navigate = useNavigate();
	let backToTimeline: HTMLButtonElement | undefined;
	let timeline: HTMLDivElement | undefined;
	const state = useDocumentHistoryState();
	const uiState = useDocumentHistoryUiState({
		collectionQuery: state.collectionQuery,
		collection: state.collection,
	});
	const { contentLocale } = createDocumentLocalization(state.collection);

	// ----------------------------------
	// Memos
	const documentLabel = createMemo(() => {
		const document = state.document();
		return document
			? getDocumentPreviewLabel({
					collection: state.collection(),
					document,
					contentLocale: contentLocale() ?? "",
				})
			: undefined;
	});

	// ----------------------------------
	// Effects
	usePageTitle(() => {
		const subject = documentLabel() ?? state.collectionName();
		return subject ? `${T()("common.history")} · ${subject}` : undefined;
	});
	//* the agent reads the selected version itself, so the screen only names it
	useAgentScreen(() => {
		const label = documentLabel();
		const documentId = state.documentId();
		if (label === undefined || documentId === undefined) return undefined;
		return {
			type: "history",
			tabId,
			label: screenLabel(`${T()("common.history")} · ${label}`),
			collectionKey: state.collectionKey(),
			documentId,
			versionId: state.selectedItem()?.id ?? null,
		};
	});

	// ----------------------------------
	// Functions
	//* In a single column the detail panel follows the entire timeline.
	const selectItem = (item: TimelineItem) => {
		state.handleSelectItem(item);
		if (!backToTimeline?.offsetWidth) return;
		backToTimeline.focus({ preventScroll: true });
		backToTimeline.scrollIntoView({ block: "start" });
	};
	const returnToTimeline = () => {
		const selectedCard = timeline?.querySelector<HTMLButtonElement>(
			'button[aria-current="true"]',
		);
		selectedCard?.focus({ preventScroll: true });
		selectedCard?.scrollIntoView({ block: "center" });
	};

	// ----------------------------------
	// Effects
	//* Redirect out of the history view when the document/collection isn't available.
	createEffect(
		() => {
			if (state.collectionAccessError()) return "/admin";
			if (!state.documentAccessError()) return undefined;
			return state.collection()?.mode === "multiple"
				? `/admin/collections/${state.collectionKey()}`
				: "/admin";
		},
		(redirect) => {
			if (redirect) navigate(redirect, { replace: true });
		},
	);

	// ----------------------------------
	// Render
	return (
		<Switch>
			<Match when={state.isLoadingError()}>
				<ErrorState
					headingLevel={1}
					class="min-h-screen"
					icon={<TbOutlineAlertTriangle />}
					actions={
						<Button
							variant="primary"
							size="sm"
							loading={state.isRetrying()}
							onClick={state.retryLoad}
						>
							{T()("common.try.again")}
						</Button>
					}
				/>
			</Match>
			<Match when={state.isLoading()}>
				<PageLayout.Root>
					<Skeleton class="flex grow flex-col bg-background">
						<div class="flex h-17 flex-col justify-center gap-1 border-b border-line px-4 md:px-6">
							<span class="skeleton block h-6 w-44" />
							<span class="skeleton block h-3 w-32" />
						</div>
						<div class="grow p-4 md:p-6">
							<span class="skeleton block h-44 w-full max-w-sm" />
						</div>
					</Skeleton>
				</PageLayout.Root>
			</Match>
			<Match when={state.isSuccess()}>
				<PageLayout.Root>
					<PageBuilderHeader
						mode={undefined}
						documentLabel={documentLabel()}
						state={{
							collection: state.collection,
							collectionKey: state.collectionKey,
							collectionName: state.collectionName,
							collectionSingularName: state.collectionSingularName,
							documentId: state.documentId,
							document: state.document,
							ui: uiState,
							showRevisionNavigation: () => true,
						}}
						actions={{}}
					/>
					<div class="@container/history dotted-background grow">
						<div class="relative grid grid-cols-1 items-start gap-5 px-4 py-4 md:gap-6 md:p-6 @3xl/history:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
							<div class="min-w-0">
								<h2 class="mb-4 wrap-anywhere">
									{documentLabel() || state.collectionName()}
								</h2>
								<div ref={timeline} class="ms-2 border-s border-line ps-4">
									<For each={state.timelineData()}>
										{(group) => (
											<div class="mb-5 last:mb-0">
												<div class="mb-2">
													<span class="inline-block text-xs font-medium text-muted">
														{group.dateLabel}
													</span>
												</div>
												<div class="space-y-3">
													<For each={group.items}>
														{(item) => (
															<TimelineCard
																item={item}
																state={state}
																onSelect={selectItem}
															/>
														)}
													</For>
												</div>
											</div>
										)}
									</For>
									<Show when={state.hasMore()}>
										<div class="mt-4">
											<Button
												variant="outline"
												size="sm"
												onClick={state.loadMore}
												loading={state.isLoadingMore()}
												class="w-full"
											>
												{T()("common.load.more")}
											</Button>
										</div>
									</Show>
								</div>
							</div>
							<div class="min-w-0 @3xl/history:sticky @3xl/history:top-[calc(var(--document-header-bar-height)+1rem)]">
								<Show when={state.selectedItem()}>
									{(item) => (
										<>
											<div class="mb-3 @3xl/history:hidden">
												<Button
													ref={backToTimeline}
													variant="ghost"
													size="sm"
													class="-ms-2 scroll-mt-[calc(var(--document-header-bar-height)+1rem)]"
													onClick={returnToTimeline}
												>
													<TbOutlineArrowUp size={14} />
													{T()("documents.revisions.timeline.back")}
												</Button>
											</div>
											<TimelineDetails item={item()} state={state} />
										</>
									)}
								</Show>
							</div>
						</div>
					</div>
				</PageLayout.Root>
				<RestoreRevisionModal
					versionId={() => state.selectedItem()?.id ?? null}
					latestAccess={state.latestAccess()}
					state={{
						open: state.restoreRevisionOpen(),
						setOpen: state.setRestoreRevisionOpen,
					}}
					loading={state.restoreRevision.action.isPending}
					error={state.restoreRevision.errors()?.message}
					callbacks={{
						onConfirm: state.confirmRestoreRevision,
						onCancel: state.cancelRestoreRevision,
					}}
				/>
			</Match>
		</Switch>
	);
};

export default DocumentHistoryPage;
