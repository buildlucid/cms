import type { RequestSummary, RequestType } from "@types";
import {
	TbOutlineCalendar,
	TbOutlineCircleCheck,
	TbOutlineLetterT,
	TbOutlineTag,
	TbOutlineUser,
	TbOutlineUsers,
} from "solid-icons/tb";
import { type Component, createEffect, createSignal, For } from "solid-js";
import Drawer from "@/components/Drawer/Drawer";
import EmptyState from "@/components/EmptyState/EmptyState";
import Pagination from "@/components/Pagination/Pagination";
import QueryBoundary from "@/components/QueryBoundary/QueryBoundary";
import QueryToolbar from "@/components/QueryToolbar/QueryToolbar";
import RequestTableRow from "@/components/RequestTableRow/RequestTableRow";
import SelectionFooter from "@/components/SelectionFooter/SelectionFooter";
import Table from "@/components/Table/Table";
import useQueryState, {
	booleanFilter,
	pagination,
	sort,
	textFilter,
} from "@/hooks/useQueryState/useQueryState";
import api from "@/services/api";
import T from "@/translations";

/** The picked request IDs, with the requests that were shown when picked. */
type RequestSelection = { value: number[]; refs: RequestSummary[] };

interface RequestSelectDrawerProps {
	state: {
		open: boolean;
		setOpen: (state: boolean) => void;
		/** Only lists requests this document can be added to. Open requests are listed without it. */
		document?: { collectionKey: string; documentId: number };
		/** Only lists requests of this type, eg. update requests to add changes to. */
		type?: RequestType;
		multiple?: boolean;
		selected?: number[];
		/** Details of already selected requests, so confirming them again keeps them. */
		selectedRefs?: RequestSummary[];
		zIndex?: number;
	};
	callbacks: {
		onSelect: (selection: RequestSelection) => void;
	};
}

/** Picks open requests that can accept the document. */
const RequestSelectDrawer: Component<RequestSelectDrawerProps> = (props) => {
	// ----------------------------------------
	// Render
	return (
		<Drawer.Root
			open={props.state.open}
			onOpenChange={props.state.setOpen}
			zIndex={props.state.zIndex}
		>
			<Drawer.Header>
				<Drawer.Title>
					{props.state.multiple
						? T()("requests.select.title.multiple")
						: T()("requests.select.title")}
				</Drawer.Title>
			</Drawer.Header>
			<Drawer.Body>
				<RequestSelectContent
					document={props.state.document}
					type={props.state.type}
					multiple={props.state.multiple}
					selected={props.state.selected}
					selectedRefs={props.state.selectedRefs}
					onClose={() => props.state.setOpen(false)}
					onSelect={(selection) => {
						props.callbacks.onSelect(selection);
						props.state.setOpen(false);
					}}
				/>
			</Drawer.Body>
		</Drawer.Root>
	);
};

const RequestSelectContent: Component<{
	document?: { collectionKey: string; documentId: number };
	type?: RequestType;
	multiple?: boolean;
	selected?: number[];
	selectedRefs?: RequestSummary[];
	onClose: () => void;
	onSelect: (selection: RequestSelection) => void;
}> = (props) => {
	// ----------------------------------------
	// State & Hooks
	const [selected, setSelected] = createSignal<number[]>([]);
	//* picked requests, kept so they still come back after changing page
	const picked = new Map<number, RequestSummary>();
	const searchParams = useQueryState({
		mode: "memory",
		schema: {
			filters: {
				title: textFilter(),
				approval: textFilter(),
				assignedToMe: booleanFilter(),
				scheduled: booleanFilter(),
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
			filters: {
				addable: () =>
					props.document
						? `${props.document.collectionKey}:${props.document.documentId}`
						: undefined,
				status: () => (props.document ? undefined : "open"),
				type: () => props.type,
			},
		},
		enabled: () => searchParams.ready(),
	});
	const collections = api.collections.useGetAll({ queryParams: {} });

	// ----------------------------------------
	// Functions
	const toggleSelected = (request: RequestSummary) => {
		picked.set(request.id, request);
		setSelected((current) => {
			if (current.includes(request.id)) {
				return current.filter((id) => id !== request.id);
			}
			return props.multiple ? [...current, request.id] : [request.id];
		});
	};
	const confirmSelection = () =>
		props.onSelect({
			value: selected(),
			refs: selected().flatMap((id) => {
				const request =
					picked.get(id) ??
					requests.data?.data.find((candidate) => candidate.id === id);
				return request ? [request] : [];
			}),
		});

	// ----------------------------------------
	// Effects
	createEffect(
		() => [props.selected, props.selectedRefs] as const,
		([selected, selectedRefs]) => {
			for (const request of selectedRefs ?? []) {
				picked.set(request.id, request);
			}
			setSelected(selected ?? []);
		},
	);

	// ----------------------------------------
	// Render
	return (
		<div class="flex h-full flex-col">
			<QueryToolbar
				queryState={searchParams}
				padding="none"
				class="mb-4"
				search
				filterSubject={T()("requests.title")}
				filterFields={[
					{ label: T()("common.title"), key: "title", type: "text" },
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
				]}
				sorts={[
					{ label: T()("common.updated.at"), key: "updatedAt" },
					{ label: T()("common.created.at"), key: "createdAt" },
					{ label: T()("common.scheduled.for"), key: "scheduledAt" },
				]}
				onResetFilters={searchParams.clearFilters}
			/>

			<QueryBoundary
				error={requests.isLoadingError}
				onRetry={() => requests.refetch()}
				empty={requests.data?.data.length === 0}
				queryState={searchParams}
				onResetFilters={searchParams.clearFilters}
				emptyFallback={
					<EmptyState
						title={T()("requests.empty.title")}
						description={T()("requests.select.empty.description")}
					/>
				}
				appearance="panel"
			>
				<Table.Root
					id="requests.select"
					rowCount={requests.data?.data.length ?? 0}
					queryState={searchParams}
					columns={[
						{ label: T()("common.select"), hideLabel: true, key: "select" },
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
					padding="sm"
					variant="secondary"
				>
					<For keyed={false} each={requests.data?.data ?? []}>
						{(request, index) => (
							<RequestTableRow
								index={index}
								request={request()}
								collections={collections.data?.data ?? []}
								selection={{
									selected: selected().includes(request().id),
									onChange: () => toggleSelected(request()),
								}}
							/>
						)}
					</For>
				</Table.Root>
				<Pagination
					perPage={[10, 20, 40]}
					queryState={searchParams}
					pagination={requests.data?.pagination}
					loading={requests.isLoading}
					padding="sm"
					class="mt-auto"
				/>
			</QueryBoundary>

			<SelectionFooter
				count={selected().length}
				allowClear={
					props.multiple &&
					(props.selected?.length ?? props.selectedRefs?.length ?? 0) > 0
				}
				onClose={props.onClose}
				onConfirm={confirmSelection}
			/>
		</div>
	);
};

export default RequestSelectDrawer;
