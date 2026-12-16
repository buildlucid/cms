import {
	TbOutlineCalendar,
	TbOutlineLetterT,
	TbOutlineShield,
	TbOutlineWorld,
} from "solid-icons/tb";
import { type Accessor, type Component, createMemo, For, Show } from "solid-js";
import Button from "@/components/Button/Button";
import Drawer from "@/components/Drawer/Drawer";
import EmptyState from "@/components/EmptyState/EmptyState";
import Pagination from "@/components/Pagination/Pagination";
import QueryBoundary from "@/components/QueryBoundary/QueryBoundary";
import QueryToolbar from "@/components/QueryToolbar/QueryToolbar";
import Table from "@/components/Table/Table";
import UserLoginTableRow from "@/components/UserLoginTableRow/UserLoginTableRow";
import useQueryState, {
	pagination,
	sort,
	textFilter,
} from "@/hooks/useQueryState/useQueryState";
import useScopedListState from "@/hooks/useScopedListState/useScopedListState";
import api from "@/services/api";
import T from "@/translations";

interface ViewUserLoginsPanelProps {
	id: Accessor<number | undefined>;
	state: {
		open: boolean;
		setOpen: (_state: boolean) => void;
	};
}

const ViewUserLoginsDrawer: Component<ViewUserLoginsPanelProps> = (props) => {
	// ---------------------------------
	// Render
	return (
		<Drawer.Root open={props.state.open} onOpenChange={props.state.setOpen}>
			<Drawer.Header>
				<Drawer.Title>{T()("panels.users.logins.title")}</Drawer.Title>
				<Drawer.Description>
					{T()("panels.users.logins.description")}
				</Drawer.Description>
			</Drawer.Header>
			<Drawer.Body>
				<ViewUserLoginsPanelContent {...props} />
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

const ViewUserLoginsPanelContent: Component<ViewUserLoginsPanelProps> = (
	props,
) => {
	// ---------------------------------
	// Hooks
	const searchParams = useQueryState({
		mode: "memory",
		schema: {
			filters: {
				authMethod: textFilter(),
				ipAddress: textFilter(),
				userAgent: textFilter(),
				createdAt: textFilter(),
			},
			sorts: {
				createdAt: sort({ defaultValue: "desc" }),
			},
			pagination: pagination({ defaultPerPage: 10 }),
		},
		singleSort: true,
	});

	// ---------------------------------
	// Memos
	const canFetch = createMemo(
		() => props.state.open && props.id() !== undefined && searchParams.ready(),
	);

	// ---------------------------------
	// Queries
	const userLogins = api.userLogins.useGetMultiple({
		queryParams: {
			queryString: searchParams.queryString,
			location: {
				userId: props.id,
			},
		},
		enabled: canFetch,
	});
	const userLoginsList = useScopedListState(userLogins, props.id);

	// ---------------------------------
	// Render
	return (
		<div class="flex h-full flex-col">
			<Show when={props.id() !== undefined}>
				<QueryToolbar
					queryState={searchParams}
					padding="none"
					class="mb-4"
					search="ipAddress"
					filterSubject={T()("panels.users.logins.title")}
					filterFields={[
						{
							label: T()("common.auth.method"),
							key: "authMethod",
							type: "text",
						},
						{
							label: T()("common.ip.address"),
							key: "ipAddress",
							type: "text",
						},
						{
							label: T()("users.agent"),
							key: "userAgent",
							type: "text",
						},
						{
							label: T()("common.created.at"),
							key: "createdAt",
							type: "datetime",
						},
					]}
					sorts={[
						{
							label: T()("common.created.at"),
							key: "createdAt",
						},
					]}
				/>
				<QueryBoundary
					error={userLogins.isLoadingError}
					onRetry={() => userLogins.refetch()}
					empty={userLogins.data?.data.length === 0}
					queryState={searchParams}
					emptyFallback={
						<EmptyState
							title={T()("empty.states.user.logins.title")}
							description={T()("empty.states.user.logins.description")}
						/>
					}
					appearance="panel"
				>
					<Table.Root
						id="user.logins"
						rowCount={userLogins.data?.data.length || 0}
						queryState={searchParams}
						columns={[
							{
								label: T()("common.auth.method"),
								key: "authMethod",
								icon: TbOutlineShield,
							},
							{
								label: T()("common.ip.address"),
								key: "ipAddress",
								icon: TbOutlineWorld,
							},
							{
								label: T()("users.agent"),
								key: "userAgent",
								icon: TbOutlineLetterT,
							},
							{
								label: T()("common.created.at"),
								key: "createdAt",
								icon: TbOutlineCalendar,
								sortable: true,
							},
						]}
						loading={userLoginsList.loading()}
						stale={userLoginsList.stale()}
						padding="sm"
						variant="secondary"
					>
						<For keyed={false} each={userLogins.data?.data || []}>
							{(login, i) => <UserLoginTableRow index={i} login={login()} />}
						</For>
					</Table.Root>
					<Pagination
						perPage={[5, 10, 20]}
						queryState={searchParams}
						pagination={userLogins.data?.pagination}
						loading={userLoginsList.loading()}
						padding="sm"
						class="mt-auto"
					/>
				</QueryBoundary>
			</Show>
		</div>
	);
};

export default ViewUserLoginsDrawer;
