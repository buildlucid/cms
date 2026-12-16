import { useQueryClient } from "@tanstack/solid-query";
import type { RequestSummary } from "@types";
import {
	TbOutlineCalendar,
	TbOutlineCircleCheck,
	TbOutlineLetterT,
	TbOutlineTag,
	TbOutlineUser,
	TbOutlineUsers,
} from "solid-icons/tb";
import { type Component, createMemo, createSignal, For } from "solid-js";
import CreateMenu from "@/components/CreateMenu/CreateMenu";
import EmptyState from "@/components/EmptyState/EmptyState";
import {
	type FilterPreset,
	findActiveFilterPreset,
} from "@/components/FilterPanel/preset-state";
import Listing from "@/components/Listing/Listing";
import PageLayout from "@/components/PageLayout/PageLayout";
import QueryBoundary from "@/components/QueryBoundary/QueryBoundary";
import RequestDeleteModal from "@/components/RequestDeleteModal/RequestDeleteModal";
import RequestPublishModal from "@/components/RequestPublishModal/RequestPublishModal";
import RequestTableRow from "@/components/RequestTableRow/RequestTableRow";
import RequestUnpublishModal from "@/components/RequestUnpublishModal/RequestUnpublishModal";
import RequestUpdateModal from "@/components/RequestUpdateModal/RequestUpdateModal";
import { useAgentScreen } from "@/hooks/useAgentScreen/useAgentScreen";
import { useAgentSession } from "@/hooks/useAgentSession/useAgentSession";
import { usePageTitle } from "@/hooks/usePageTitle/usePageTitle";
import useQueryState, {
	booleanFilter,
	numberFilter,
	pagination,
	sort,
	textFilter,
} from "@/hooks/useQueryState/useQueryState";
import { useTableSelection } from "@/hooks/useTableSelection/useTableSelection";
import api from "@/services/api";
import { queryKeys } from "@/services/query-keys";
import T from "@/translations";
import type { AgentReferenceItem } from "@/utils/agent-references";
import helpers from "@/utils/helpers";
import {
	countRequestQueue,
	requestQueues,
	requestTypeKeys,
	requestTypes,
} from "@/utils/requests";
import { tabId } from "@/utils/tab-id";

const RequestsPage: Component = () => {
	// ----------------------------------------
	// State & Hooks
	usePageTitle(() => T()("requests.title"));
	const queryClient = useQueryClient();
	const session = useAgentSession();
	const selection = useTableSelection<RequestSummary>();
	const [createOpen, setCreateOpen] = createSignal(false);
	const [unpublishOpen, setUnpublishOpen] = createSignal(false);
	const [deleteOpen, setDeleteOpen] = createSignal(false);
	const [updateOpen, setUpdateOpen] = createSignal(false);
	const searchParams = useQueryState({
		mode: "url",
		schema: {
			filters: {
				type: textFilter(),
				title: textFilter(),
				status: textFilter({ defaultValue: "open" }),
				//* no default, so clearing it shows completed and closed requests too
				approval: textFilter(),
				scheduled: booleanFilter(),
				failed: booleanFilter(),
				assignedToMe: booleanFilter(),
				createdBy: numberFilter(),
				collectionKey: textFilter(),
				document: textFilter(),
				createdAt: textFilter(),
				updatedAt: textFilter(),
				scheduledAt: textFilter(),
			},
			sorts: {
				updatedAt: sort({ defaultValue: "desc" }),
				createdAt: sort(),
				scheduledAt: sort(),
			},
			pagination: pagination({ defaultPerPage: 20 }),
		},
		singleSort: true,
	});

	// ----------------------------------------
	// Queries
	const requests = api.requests.useGetMultiple({
		queryParams: {
			queryString: searchParams.queryString,
		},
		enabled: () => searchParams.ready(),
	});
	const overview = api.requests.useGetOverview({ queryParams: {} });
	const collections = api.collections.useGetAll({ queryParams: {} });

	// ----------------------------------------
	// Memos
	const presets = createMemo(() => {
		const overviewData = overview.data?.data;
		const items: FilterPreset[] = [
			...requestQueues.map((queue): FilterPreset => ({
				key: queue.key,
				label: queue.label(),
				count: overviewData
					? countRequestQueue(overviewData, queue)
					: undefined,
				loading: overview.isLoading,
				filters: queue.filters,
			})),
			...requestTypeKeys.map((type): FilterPreset => ({
				key: type,
				label: requestTypes[type].filter(),
				count: overviewData
					? overviewData[type].awaitingApproval + overviewData[type].approved
					: undefined,
				loading: overview.isLoading,
				filters: {
					status: { value: "open", operator: "=" },
					type: { value: type, operator: "=" },
				},
			})),
		];
		return items;
	});
	const collectionKeys = createMemo(() =>
		(collections.data?.data ?? []).map((collection) => collection.key),
	);
	const collectionOptions = createMemo(() =>
		(collections.data?.data ?? []).map((collection) => ({
			value: collection.key,
			label:
				helpers.getLocaleValue({
					value: collection.details.labels.plural,
					fallback: collection.key,
				}) || collection.key,
		})),
	);

	// ----------------------------------------
	// Functions
	const addSelectedToChat = async (rows: RequestSummary[]) =>
		session.attach(
			rows.map((request): AgentReferenceItem => ({
				type: "request",
				requestId: request.id,
				label: request.title,
			})),
		);

	// ----------------------------------------
	// Effects
	useAgentScreen(() => ({
		type: "requests",
		tabId,
		label: T()("requests.title"),
		filter: findActiveFilterPreset(presets(), searchParams)?.label ?? null,
	}));

	// ----------------------------------------
	// Render
	return (
		<PageLayout.Root>
			<Listing.Root
				title={T()("requests.title")}
				description={T()("requests.description")}
				actions={
					<CreateMenu
						actions={[
							{
								type: "button",
								label: T()("requests.create.update.action"),
								icon: "pen",
								onClick: () => setUpdateOpen(true),
							},
							{
								type: "button",
								label: T()("requests.create.publish.action"),
								icon: "upload",
								onClick: () => setCreateOpen(true),
							},
							{
								type: "button",
								label: T()("requests.create.unpublish.action"),
								icon: "cloud-off",
								onClick: () => setUnpublishOpen(true),
							},
							{
								type: "button",
								label: T()("requests.create.delete.action"),
								icon: "trash",
								onClick: () => setDeleteOpen(true),
							},
						]}
					/>
				}
				queryState={searchParams}
				onRefresh={() => {
					queryClient.invalidateQueries({
						queryKey: queryKeys.requests.all(),
					});
				}}
				filterPresets={presets()}
				filterFields={[
					{ label: T()("common.title"), key: "title", type: "text" },
					{
						label: T()("requests.type"),
						key: "type",
						type: "select",
						options: requestTypeKeys.map((type) => ({
							label: requestTypes[type].label(),
							value: type,
						})),
					},
					{
						label: T()("common.status"),
						key: "status",
						type: "select",
						options: [
							{ label: T()("requests.state.open"), value: "open" },
							{ label: T()("requests.state.completed"), value: "completed" },
							{ label: T()("requests.state.closed"), value: "closed" },
						],
					},
					{
						label: T()("requests.filter.approval"),
						key: "approval",
						type: "select",
						options: [
							{ label: T()("requests.state.approved"), value: "approved" },
							{ label: T()("requests.state.pending"), value: "pending" },
						],
					},
					{
						label: T()("requests.filter.assigned"),
						key: "assignedToMe",
						type: "checkbox",
					},
					{
						label: T()("requests.filter.scheduled"),
						key: "scheduled",
						type: "checkbox",
					},
					{
						label: T()("requests.state.failed"),
						key: "failed",
						type: "checkbox",
					},
					{
						label: T()("common.created.by"),
						key: "createdBy",
						type: "user",
					},
					{
						label: T()("common.collection"),
						key: "collectionKey",
						type: "select",
						options: collectionOptions(),
					},
					{
						label: T()("common.document"),
						key: "document",
						type: "relation",
						collections: collectionKeys(),
						operators: ["="],
					},
					{
						label: T()("common.created.at"),
						key: "createdAt",
						type: "datetime",
					},
					{
						label: T()("common.updated.at"),
						key: "updatedAt",
						type: "datetime",
					},
					{
						label: T()("common.scheduled.for"),
						key: "scheduledAt",
						type: "datetime",
					},
				]}
				sorts={[
					{ label: T()("common.updated.at"), key: "updatedAt" },
					{ label: T()("common.created.at"), key: "createdAt" },
					{ label: T()("common.scheduled.for"), key: "scheduledAt" },
				]}
				perPage={[10, 20, 40]}
			>
				<QueryBoundary
					error={requests.isLoadingError}
					onRetry={() => requests.refetch()}
					empty={requests.data?.data.length === 0}
					queryState={searchParams}
					emptyFallback={
						<EmptyState
							title={T()("requests.empty.title")}
							description={T()("requests.empty.description")}
						/>
					}
					class="flex-1 h-full"
				>
					<Listing.Table
						id="requests.list"
						rowCount={requests.data?.data.length ?? 0}
						data={requests.data?.data}
						selection={selection}
						selectActions={
							session.panel.available() &&
							session.attachAgent()?.features.requests.attach === true
								? [
										{
											label: T()("agent.attach"),
											icon: "chat",
											onClick: addSelectedToChat,
										},
									]
								: []
						}
						columns={[
							{
								label: T()("requests.request"),
								key: "title",
								icon: TbOutlineLetterT,
								minWidth: 280,
							},
							{
								label: T()("requests.type"),
								key: "type",
								icon: TbOutlineTag,
							},
							{
								label: T()("common.status"),
								key: "status",
								icon: TbOutlineCircleCheck,
							},
							{
								label: T()("requests.reviewers"),
								key: "reviewers",
								icon: TbOutlineUsers,
							},
							{
								label: T()("common.created.by"),
								key: "createdBy",
								icon: TbOutlineUser,
							},
							{
								label: T()("common.scheduled.for"),
								key: "scheduledAt",
								icon: TbOutlineCalendar,
								sortable: true,
							},
							{
								label: T()("common.updated.at"),
								key: "updatedAt",
								icon: TbOutlineCalendar,
								sortable: true,
							},
						]}
						loading={requests.isLoading}
						stale={requests.isPlaceholderData}
					>
						<For keyed={false} each={requests.data?.data ?? []}>
							{(request, index) => (
								<RequestTableRow
									index={index}
									request={request()}
									collections={collections.data?.data ?? []}
								/>
							)}
						</For>
					</Listing.Table>
				</QueryBoundary>
				<Listing.Footer
					pagination={requests.data?.pagination}
					loading={requests.isLoading}
				/>
			</Listing.Root>
			<RequestUpdateModal open={updateOpen()} setOpen={setUpdateOpen} />
			<RequestPublishModal open={createOpen()} setOpen={setCreateOpen} />
			<RequestUnpublishModal
				open={unpublishOpen()}
				setOpen={setUnpublishOpen}
			/>
			<RequestDeleteModal open={deleteOpen()} setOpen={setDeleteOpen} />
		</PageLayout.Root>
	);
};

export default RequestsPage;
