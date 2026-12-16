import {
	TbOutlineCalendar,
	TbOutlineLetterT,
	TbOutlineListNumbers,
} from "solid-icons/tb";
import { type Accessor, type Component, createMemo, For, Show } from "solid-js";
import Button from "@/components/Button/Button";
import Drawer from "@/components/Drawer/Drawer";
import EmptyState from "@/components/EmptyState/EmptyState";
import JobTableRow from "@/components/JobTableRow/JobTableRow";
import Pagination from "@/components/Pagination/Pagination";
import QueryBoundary from "@/components/QueryBoundary/QueryBoundary";
import QueryToolbar from "@/components/QueryToolbar/QueryToolbar";
import Table from "@/components/Table/Table";
import useQueryState, {
	pagination,
	sort,
	textFilter,
} from "@/hooks/useQueryState/useQueryState";
import useScopedListState from "@/hooks/useScopedListState/useScopedListState";
import api from "@/services/api";
import T from "@/translations";

interface ViewScheduleRunsPanelProps {
	id: Accessor<string | undefined>;
	state: {
		open: boolean;
		setOpen: (_state: boolean) => void;
	};
}

const ViewScheduleRunsDrawer: Component<ViewScheduleRunsPanelProps> = (
	props,
) => {
	// ----------------------------------
	// Render
	return (
		<Drawer.Root open={props.state.open} onOpenChange={props.state.setOpen}>
			<Drawer.Header>
				<Drawer.Title>{T()("panels.jobs.schedules.runs.title")}</Drawer.Title>
				<Drawer.Description>
					{T()("panels.jobs.schedules.runs.description")}
				</Drawer.Description>
			</Drawer.Header>
			<Drawer.Body>
				<ViewScheduleRunsPanelContent {...props} />
			</Drawer.Body>
			<Drawer.Footer>
				<Drawer.Actions>
					<Button
						size="md"
						variant="outline"
						onClick={() => props.state.setOpen(false)}
					>
						{T()("common.close")}
					</Button>
				</Drawer.Actions>
			</Drawer.Footer>
		</Drawer.Root>
	);
};

const ViewScheduleRunsPanelContent: Component<ViewScheduleRunsPanelProps> = (
	props,
) => {
	// ----------------------------------
	// Hooks & State
	const searchParams = useQueryState({
		mode: "memory",
		schema: {
			filters: {
				status: textFilter(),
				createdAt: textFilter(),
			},
			sorts: {
				createdAt: sort({ defaultValue: "desc" }),
				attempts: sort(),
			},
			pagination: pagination({ defaultPerPage: 10 }),
		},
		singleSort: true,
	});

	// ----------------------------------
	// Memos
	const canFetch = createMemo(
		() => props.state.open && props.id() !== undefined && searchParams.ready(),
	);

	// ----------------------------------
	// Queries
	const jobs = api.jobs.useGetMultiple({
		queryParams: {
			queryString: searchParams.queryString,
			filters: { scheduleKey: props.id },
		},
		enabled: canFetch,
	});
	const jobsList = useScopedListState(jobs, () => props.id());

	// ----------------------------------
	// Render
	return (
		<div class="flex h-full flex-col">
			<Show when={props.id() !== undefined}>
				<QueryToolbar
					queryState={searchParams}
					padding="none"
					class="mb-4"
					filterSubject={T()("panels.jobs.schedules.runs.title")}
					filterFields={[
						{
							label: T()("common.status"),
							key: "status",
							type: "select",
							options: [
								{ label: T()("common.status.queued"), value: "queued" },
								{ label: T()("common.status.running"), value: "running" },
								{
									label: T()("common.status.completed"),
									value: "completed",
								},
								{ label: T()("common.status.failed"), value: "failed" },
								{
									label: T()("common.status.canceled"),
									value: "canceled",
								},
							],
						},
						{
							label: T()("common.created.at"),
							key: "createdAt",
							type: "datetime",
						},
					]}
					sorts={[
						{ label: T()("common.created.at"), key: "createdAt" },
						{ label: T()("common.attempts"), key: "attempts" },
					]}
				/>
				<QueryBoundary
					error={jobs.isLoadingError}
					onRetry={() => jobs.refetch()}
					empty={jobs.data?.data.length === 0}
					emptyFallback={
						<EmptyState
							title={T()("empty.states.jobs.title")}
							description={T()("empty.states.jobs.description")}
						/>
					}
					appearance="panel"
				>
					<Table.Root
						id="jobs.schedule-runs"
						rowCount={jobs.data?.data.length ?? 0}
						queryState={searchParams}
						columns={[
							{
								label: T()("common.status"),
								key: "status",
								icon: TbOutlineLetterT,
							},
							{
								label: T()("common.job"),
								key: "job",
								icon: TbOutlineLetterT,
								minWidth: 260,
							},
							{
								label: T()("jobs.trigger.type"),
								key: "trigger",
								icon: TbOutlineLetterT,
							},
							{
								label: T()("common.attempts"),
								key: "attempts",
								icon: TbOutlineListNumbers,
								sortable: true,
							},
							{
								label: T()("common.created.at"),
								key: "createdAt",
								icon: TbOutlineCalendar,
								sortable: true,
							},
							{
								label: T()("common.finished.at"),
								key: "finishedAt",
								icon: TbOutlineCalendar,
							},
						]}
						loading={jobsList.loading()}
						stale={jobsList.stale()}
						padding="sm"
						variant="secondary"
					>
						<For keyed={false} each={jobs.data?.data ?? []}>
							{(job, index) => <JobTableRow index={index} job={job()} />}
						</For>
					</Table.Root>
					<Pagination
						perPage={[5, 10, 20]}
						queryState={searchParams}
						pagination={jobs.data?.pagination}
						loading={jobsList.loading()}
						padding="sm"
						class="mt-auto"
					/>
				</QueryBoundary>
			</Show>
		</div>
	);
};

export default ViewScheduleRunsDrawer;
