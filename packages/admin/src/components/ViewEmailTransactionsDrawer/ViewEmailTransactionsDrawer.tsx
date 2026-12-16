import {
	TbOutlineCalendar,
	TbOutlineMail,
	TbOutlineMessageDots,
	TbOutlineTag,
} from "solid-icons/tb";
import { type Accessor, type Component, createMemo, For, Show } from "solid-js";
import Button from "@/components/Button/Button";
import Drawer from "@/components/Drawer/Drawer";
import EmailTransactionTableRow from "@/components/EmailTransactionTableRow/EmailTransactionTableRow";
import EmptyState from "@/components/EmptyState/EmptyState";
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

interface ViewEmailTransactionsPanelProps {
	id: Accessor<number | undefined>;
	state: {
		open: boolean;
		setOpen: (_state: boolean) => void;
	};
}

const ViewEmailTransactionsDrawer: Component<
	ViewEmailTransactionsPanelProps
> = (props) => {
	// ----------------------------------
	// Render
	return (
		<Drawer.Root open={props.state.open} onOpenChange={props.state.setOpen}>
			<Drawer.Header>
				<Drawer.Title>{T()("panels.email.transactions.title")}</Drawer.Title>
				<Drawer.Description>
					{T()("panels.email.transactions.description")}
				</Drawer.Description>
			</Drawer.Header>
			<Drawer.Body>
				<ViewEmailTransactionsPanelContent {...props} />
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

const ViewEmailTransactionsPanelContent: Component<
	ViewEmailTransactionsPanelProps
> = (props) => {
	// ----------------------------------
	// Hooks & State
	const searchParams = useQueryState({
		mode: "memory",
		schema: {
			filters: {
				deliveryStatus: textFilter(),
				adapterKey: textFilter(),
				message: textFilter(),
				createdAt: textFilter(),
			},
			sorts: {
				createdAt: sort({ defaultValue: "desc" }),
				updatedAt: sort(),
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
	const transactions = api.email.useGetTransactions({
		queryParams: {
			queryString: searchParams.queryString,
			location: { emailId: props.id },
		},
		enabled: canFetch,
	});
	const transactionsList = useScopedListState(transactions, () => props.id());

	// ----------------------------------
	// Render
	return (
		<div class="flex h-full flex-col">
			<Show when={props.id() !== undefined}>
				<QueryToolbar
					queryState={searchParams}
					padding="none"
					class="mb-4"
					search="message"
					filterSubject={T()("panels.email.transactions.title")}
					filterFields={[
						{
							label: T()("common.status"),
							key: "deliveryStatus",
							type: "select",
							options: [
								{ label: T()("common.status.scheduled"), value: "scheduled" },
								{ label: T()("common.status.sent"), value: "sent" },
								{ label: T()("common.status.delivered"), value: "delivered" },
								{ label: T()("common.status.failed"), value: "failed" },
							],
						},
						{
							label: T()("common.adapter"),
							key: "adapterKey",
							type: "text",
						},
						{
							label: T()("common.message"),
							key: "message",
							type: "text",
						},
						{
							label: T()("common.created.at"),
							key: "createdAt",
							type: "datetime",
						},
					]}
					sorts={[
						{ label: T()("common.created.at"), key: "createdAt" },
						{ label: T()("common.updated.at"), key: "updatedAt" },
					]}
				/>
				<QueryBoundary
					error={transactions.isLoadingError}
					onRetry={() => transactions.refetch()}
					empty={transactions.data?.data.length === 0}
					emptyFallback={
						<EmptyState
							title={T()("empty.states.email.transactions.title")}
							description={T()("empty.states.email.transactions.description")}
						/>
					}
					appearance="panel"
				>
					<Table.Root
						id="email.transactions"
						rowCount={transactions.data?.data.length ?? 0}
						queryState={searchParams}
						columns={[
							{
								label: T()("common.status"),
								key: "status",
								icon: TbOutlineMail,
							},
							{
								label: T()("common.adapter"),
								key: "adapterKey",
								icon: TbOutlineTag,
							},
							{
								label: T()("common.message"),
								key: "message",
								icon: TbOutlineMessageDots,
							},
							{
								label: T()("common.created.at"),
								key: "createdAt",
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
						loading={transactionsList.loading()}
						stale={transactionsList.stale()}
						padding="sm"
						variant="secondary"
					>
						<For keyed={false} each={transactions.data?.data ?? []}>
							{(transaction, index) => (
								<EmailTransactionTableRow
									index={index}
									transaction={transaction()}
								/>
							)}
						</For>
					</Table.Root>
					<Pagination
						perPage={[5, 10, 20]}
						queryState={searchParams}
						pagination={transactions.data?.pagination}
						loading={transactionsList.loading()}
						padding="sm"
						class="mt-auto"
					/>
				</QueryBoundary>
			</Show>
		</div>
	);
};

export default ViewEmailTransactionsDrawer;
