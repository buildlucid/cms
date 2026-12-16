import {
	TbOutlineCalendar,
	TbOutlineClock,
	TbOutlineLetterT,
	TbOutlineLink,
	TbOutlineLock,
} from "solid-icons/tb";
import { type Accessor, type Component, createMemo, For, Show } from "solid-js";
import Button from "@/components/Button/Button";
import DeleteShareLinkModal from "@/components/DeleteShareLinkModal/DeleteShareLinkModal";
import Drawer from "@/components/Drawer/Drawer";
import EmptyState from "@/components/EmptyState/EmptyState";
import Pagination from "@/components/Pagination/Pagination";
import QueryBoundary from "@/components/QueryBoundary/QueryBoundary";
import QueryToolbar from "@/components/QueryToolbar/QueryToolbar";
import ShareLinkTableRow from "@/components/ShareLinkTableRow/ShareLinkTableRow";
import Table from "@/components/Table/Table";
import UpsertShareLinkDrawer from "@/components/UpsertShareLinkDrawer/UpsertShareLinkDrawer";
import { Permissions } from "@/constants/permissions";
import useQueryState, {
	numberFilter,
	pagination,
	sort,
	textFilter,
} from "@/hooks/useQueryState/useQueryState";
import useRowTarget from "@/hooks/useRowTarget/useRowTarget";
import useScopedListState from "@/hooks/useScopedListState/useScopedListState";
import api from "@/services/api";
import userStore from "@/store/userStore/userStore";
import T from "@/translations";

interface ViewShareLinksPanelProps {
	id: Accessor<number | undefined>;
	state: {
		open: boolean;
		setOpen: (_state: boolean) => void;
	};
}

const ViewShareLinksDrawer: Component<ViewShareLinksPanelProps> = (props) => {
	// ---------------------------------
	// Render
	return (
		<Drawer.Root open={props.state.open} onOpenChange={props.state.setOpen}>
			<Drawer.Header>
				<Drawer.Title>
					{T()("panels.media.share.links.view.title")}
				</Drawer.Title>
			</Drawer.Header>
			<Drawer.Body>
				<ViewShareLinksPanelContent {...props} />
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

const ViewShareLinksPanelContent: Component<ViewShareLinksPanelProps> = (
	props,
) => {
	// ---------------------------------
	// Hooks
	const searchParams = useQueryState({
		mode: "memory",
		schema: {
			filters: {
				name: textFilter(),
				token: textFilter(),
				createdBy: numberFilter(),
				updatedBy: numberFilter(),
				expiresAt: textFilter(),
				createdAt: textFilter(),
				updatedAt: textFilter(),
			},
			sorts: {
				name: sort(),
				expiresAt: sort(),
				createdAt: sort({ defaultValue: "desc" }),
			},
			pagination: pagination({ defaultPerPage: 10 }),
		},
		singleSort: true,
	});

	const rowTarget = useRowTarget<"delete" | "update">({
		triggers: {
			delete: false,
			update: false,
		},
	});

	// ---------------------------------
	// Memos
	const canFetch = createMemo(
		() => props.state.open && props.id() !== undefined && searchParams.ready(),
	);
	const canUpdateShareLinks = createMemo(
		() => userStore.get.hasPermission([Permissions.MediaUpdate]).all,
	);
	const canDeleteShareLinks = createMemo(
		() => userStore.get.hasPermission([Permissions.MediaDelete]).all,
	);

	// ---------------------------------
	// Queries
	const shareLinks = api.mediaShareLinks.useGetMultiple({
		queryParams: {
			location: {
				mediaId: props.id,
			},
			queryString: searchParams.queryString,
		},
		enabled: canFetch,
	});
	const shareLinksList = useScopedListState(shareLinks, props.id);

	// ---------------------------------
	// Render
	return (
		<div class="flex h-full flex-col">
			<Show when={props.id() !== undefined}>
				<QueryToolbar
					queryState={searchParams}
					padding="none"
					class="mb-4"
					search="name"
					filterSubject={T()("panels.media.share.links.view.title")}
					filterFields={[
						{
							label: T()("common.name"),
							key: "name",
							type: "text",
						},
						{
							label: T()("common.token"),
							key: "token",
							type: "text",
						},
						{
							label: T()("common.created.by"),
							key: "createdBy",
							type: "user",
						},
						{
							label: T()("common.updated.by"),
							key: "updatedBy",
							type: "user",
						},
						{
							label: T()("common.expires.at"),
							key: "expiresAt",
							type: "datetime",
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
					]}
					sorts={[
						{
							label: T()("common.name"),
							key: "name",
						},
						{
							label: T()("common.expires.at"),
							key: "expiresAt",
						},
						{
							label: T()("common.created.at"),
							key: "createdAt",
						},
					]}
				/>
				<QueryBoundary
					error={shareLinks.isLoadingError}
					onRetry={() => shareLinks.refetch()}
					empty={shareLinks.data?.data.length === 0}
					queryState={searchParams}
					emptyFallback={
						<EmptyState
							title={T()("empty.states.media.share.links.title")}
							description={T()("empty.states.media.share.links.description")}
						/>
					}
					appearance="panel"
				>
					<Table.Root
						id="media.shareLinks"
						rowCount={shareLinks.data?.data.length || 0}
						queryState={searchParams}
						columns={[
							{
								label: T()("common.url"),
								key: "url",
								icon: TbOutlineLink,
							},
							{
								label: T()("common.name"),
								key: "name",
								icon: TbOutlineLetterT,
								sortable: true,
							},
							{
								label: T()("common.has.password"),
								key: "hasPassword",
								icon: TbOutlineLock,
							},
							{
								label: T()("common.expires.at"),
								key: "expiresAt",
								icon: TbOutlineCalendar,
								sortable: true,
							},
							{
								label: T()("common.has.expired"),
								key: "hasExpired",
								icon: TbOutlineClock,
							},
							{
								label: T()("common.created.at"),
								key: "createdAt",
								icon: TbOutlineCalendar,
								sortable: true,
							},
						]}
						loading={shareLinksList.loading()}
						stale={shareLinksList.stale()}
						padding="sm"
						variant="secondary"
					>
						<For keyed={false} each={shareLinks.data?.data || []}>
							{(link, i) => (
								<ShareLinkTableRow
									index={i}
									link={link()}
									rowTarget={rowTarget}
									permissions={{
										update: canUpdateShareLinks(),
										delete: canDeleteShareLinks(),
									}}
								/>
							)}
						</For>
					</Table.Root>
					<Pagination
						perPage={[5, 10, 20]}
						queryState={searchParams}
						pagination={shareLinks.data?.pagination}
						loading={shareLinksList.loading()}
						padding="sm"
						class="mt-auto"
					/>
				</QueryBoundary>
			</Show>

			<UpsertShareLinkDrawer
				mediaId={props.id}
				linkId={rowTarget.getTargetId}
				state={{
					open: rowTarget.getTriggers().update,
					setOpen: (state: boolean) => {
						rowTarget.setTrigger("update", state);
					},
				}}
			/>
			<DeleteShareLinkModal
				mediaId={props.id}
				linkId={rowTarget.getTargetId}
				state={{
					open: rowTarget.getTriggers().delete,
					setOpen: (state: boolean) => {
						rowTarget.setTrigger("delete", state);
					},
				}}
			/>
		</div>
	);
};

export default ViewShareLinksDrawer;
