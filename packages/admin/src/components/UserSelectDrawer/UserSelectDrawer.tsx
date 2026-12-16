import type { JSX } from "@solidjs/web";
import { TbOutlineId, TbOutlineLetterT, TbOutlineMail } from "solid-icons/tb";
import { type Component, createMemo, For, Show } from "solid-js";
import Drawer from "@/components/Drawer/Drawer";
import EmptyState from "@/components/EmptyState/EmptyState";
import Pagination from "@/components/Pagination/Pagination";
import QueryBoundary from "@/components/QueryBoundary/QueryBoundary";
import QueryToolbar from "@/components/QueryToolbar/QueryToolbar";
import SelectionFooter from "@/components/SelectionFooter/SelectionFooter";
import Table from "@/components/Table/Table";
import UserDisplay from "@/components/UserDisplay/UserDisplay";
import { Permissions, RoleReadRequirement } from "@/constants/permissions";
import useQueryState, {
	booleanFilter,
	numberFilter,
	pagination,
	sort,
	textFilter,
} from "@/hooks/useQueryState/useQueryState";
import {
	type ReferenceSelectionProps,
	type ReferenceSelectionResult,
	useReferenceSelection,
} from "@/hooks/useReferenceSelection/useReferenceSelection";
import api from "@/services/api";
import userStore from "@/store/userStore/userStore";
import T from "@/translations";
import {
	type UserRelationRef,
	userResponseToRef,
} from "@/utils/relation-field-helpers";

interface UserSelectDrawerProps {
	state: ReferenceSelectionProps<UserRelationRef> & {
		open: boolean;
		setOpen: (state: boolean) => void;
		zIndex?: number;
	};
	callbacks: Pick<UserSelectContentProps, "onSelect">;
}

interface UserSelectContentProps extends ReferenceSelectionProps<UserRelationRef> {
	topbarSlot?: JSX.Element;
	nextStep?: boolean;
	onClose: () => void;
	onSelect: (selection: ReferenceSelectionResult<UserRelationRef>) => void;
}

const UserSelectDrawer: Component<UserSelectDrawerProps> = (props) => {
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
						? T()("users.select.title.multiple")
						: T()("users.select.title")}
				</Drawer.Title>
			</Drawer.Header>
			<Drawer.Body>
				<UserSelectContent
					multiple={props.state.multiple}
					maxItems={props.state.maxItems}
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

export const UserSelectContent: Component<UserSelectContentProps> = (props) => {
	const selection = useReferenceSelection(props, userResponseToRef);
	const searchParams = useQueryState({
		mode: "memory",
		schema: {
			filters: {
				username: textFilter(),
				firstName: textFilter(),
				lastName: textFilter(),
				email: textFilter(),
				roleIds: numberFilter(),
				isLocked: booleanFilter(),
			},
			sorts: {
				createdAt: sort({ defaultValue: "desc" }),
				firstName: sort(),
				lastName: sort(),
				email: sort(),
				username: sort(),
				isLocked: sort(),
			},
			pagination: pagination({ defaultPerPage: 20 }),
		},
	});

	const users = api.users.useGetMultiple({
		queryParams: {
			queryString: searchParams.queryString,
			filters: {
				isDeleted: 0,
			},
		},
		enabled: () => searchParams.ready(),
	});
	const canReadRoles = () =>
		userStore.get.meetsRequirement(RoleReadRequirement);
	const roles = api.roles.useGetMultiple({
		queryParams: {
			include: { permissions: false },
			perPage: -1,
		},
		enabled: canReadRoles,
	});

	const isLoading = createMemo(() => users.isLoading);
	//* email addresses, and filtering or sorting by them, need users:read
	const canReadEmails = createMemo(
		() => userStore.get.hasPermission([Permissions.UsersRead]).all,
	);
	const roleOptions = createMemo(() =>
		(roles.data?.data ?? []).map((role) => ({
			value: String(role.id),
			label: role.name,
		})),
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
				filterSubject={T()("common.user")}
				filterFields={[
					{
						label: T()("common.username"),
						key: "username",
						type: "text",
					},
					{
						label: T()("common.first.name"),
						key: "firstName",
						type: "text",
					},
					{
						label: T()("common.last.name"),
						key: "lastName",
						type: "text",
					},
					...(canReadEmails()
						? [
								{
									label: T()("common.email"),
									key: "email",
									type: "text" as const,
								},
							]
						: []),
					...(canReadRoles()
						? [
								{
									label: T()("common.role"),
									key: "roleIds",
									type: "select" as const,
									options: roleOptions(),
								},
							]
						: []),
					{
						label: T()("users.status.locked.label"),
						key: "isLocked",
						type: "checkbox",
						trueLabel: T()("common.status.locked"),
						falseLabel: T()("common.status.unlocked"),
					},
				]}
				sorts={[
					{
						label: T()("common.username"),
						key: "username",
					},
					{
						label: T()("common.first.name"),
						key: "firstName",
					},
					{
						label: T()("common.last.name"),
						key: "lastName",
					},
					...(canReadEmails()
						? [{ label: T()("common.email"), key: "email" }]
						: []),
					{
						label: T()("users.status.locked.label"),
						key: "isLocked",
					},
					{
						label: T()("common.created.at"),
						key: "createdAt",
					},
				]}
				onResetFilters={searchParams.clearFilters}
			>
				{props.topbarSlot}
			</QueryToolbar>

			<QueryBoundary
				error={users.isLoadingError}
				onRetry={() => users.refetch()}
				empty={users.data?.data.length === 0}
				queryState={searchParams}
				onResetFilters={searchParams.clearFilters}
				emptyFallback={
					<EmptyState
						title={T()("empty.states.users.title")}
						description={T()("empty.states.users.description")}
					/>
				}
				appearance="panel"
			>
				<Table.Root
					id="users.select"
					rowCount={users.data?.data.length || 0}
					queryState={searchParams}
					columns={[
						{
							label: T()("common.select"),
							hideLabel: true,
							key: "select",
						},
						{
							label: T()("common.username"),
							key: "username",
							icon: TbOutlineId,
						},
						{
							label: T()("common.first.name"),
							key: "firstName",
							icon: TbOutlineLetterT,
						},
						{
							label: T()("common.last.name"),
							key: "lastName",
							icon: TbOutlineLetterT,
						},
						...(canReadEmails()
							? [
									{
										label: T()("common.email"),
										key: "email",
										icon: TbOutlineMail,
									},
								]
							: []),
					]}
					loading={isLoading()}
					stale={users.isPlaceholderData}
					padding="sm"
					variant="secondary"
				>
					<For keyed={false} each={users.data?.data || []}>
						{(user, i) => (
							<Table.Row
								index={i}
								selection={{
									selected: selection.isSelected(user()),
									disabled: selection.disabled(user()),
									onChange: () => selection.toggle(user()),
								}}
							>
								<Table.Cell column="username">
									<UserDisplay
										user={{
											username: user().username,
											firstName: user().firstName,
											lastName: user().lastName,
											profilePicture: user().profilePicture,
										}}
										variant="horizontal"
										size="sm"
										nameFormat="username"
									/>
								</Table.Cell>
								<Table.Text column="firstName" text={user().firstName} />
								<Table.Text column="lastName" text={user().lastName} />
								<Show when={canReadEmails()}>
									<Table.Text column="email" text={user().email} />
								</Show>
							</Table.Row>
						)}
					</For>
				</Table.Root>
				<Pagination
					perPage={[10, 20, 40]}
					queryState={searchParams}
					pagination={users.data?.pagination}
					loading={users.isLoading}
					padding="sm"
					class="mt-auto"
				/>
			</QueryBoundary>

			<SelectionFooter
				count={selection.count()}
				max={selection.limit()}
				allowClear={
					!props.nextStep &&
					(props.selected?.length ?? props.selectedRefs?.length ?? 0) > 0
				}
				confirmLabel={props.nextStep ? T()("common.continue") : undefined}
				onClose={props.onClose}
				onConfirm={() => props.onSelect(selection.result())}
			/>
		</div>
	);
};

export default UserSelectDrawer;
