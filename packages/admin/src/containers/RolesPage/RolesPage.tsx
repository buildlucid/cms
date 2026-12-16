import { useQueryClient } from "@tanstack/solid-query";
import { type Component, createMemo, createSignal } from "solid-js";
import CreateMenu, {
	type CreateMenuAction,
} from "@/components/CreateMenu/CreateMenu";
import Listing from "@/components/Listing/Listing";
import PageLayout from "@/components/PageLayout/PageLayout";
import { RolesList } from "@/components/RolesList/RolesList";
import UpsertRoleDrawer from "@/components/UpsertRoleDrawer/UpsertRoleDrawer";
import { Permissions } from "@/constants/permissions";
import { usePageTitle } from "@/hooks/usePageTitle/usePageTitle";
import useQueryState, {
	booleanFilter,
	sort,
	textFilter,
} from "@/hooks/useQueryState/useQueryState";
import { queryKeys } from "@/services/query-keys";
import userStore from "@/store/userStore/userStore";
import T from "@/translations";

const RolesPage: Component = () => {
	// ----------------------------------
	// Hooks & State
	usePageTitle(() => T()("routes.roles.title"));
	const queryClient = useQueryClient();
	const searchParams = useQueryState({
		mode: "url",
		schema: {
			filters: {
				name: textFilter(),
				description: textFilter(),
				locked: booleanFilter(),
				createdAt: textFilter(),
				updatedAt: textFilter(),
			},
			sorts: {
				name: sort(),
				createdAt: sort(),
			},
		},
		singleSort: true,
	});
	const [openCreateRolePanel, setOpenCreateRolePanel] = createSignal(false);

	// ----------------------------------
	// Memos
	const canCreate = createMemo(
		() => userStore.get.hasPermission([Permissions.RolesCreate]).all,
	);
	const createActions = createMemo<CreateMenuAction[]>(() =>
		canCreate()
			? [
					{
						type: "button",
						label: T()("roles.create.action"),
						onClick: () => setOpenCreateRolePanel(true),
					},
				]
			: [],
	);

	// ----------------------------------
	// Render
	return (
		<PageLayout.Root>
			<Listing.Root
				title={T()("routes.roles.title")}
				description={T()("routes.roles.description")}
				actions={<CreateMenu actions={createActions()} />}
				queryState={searchParams}
				onRefresh={() => {
					queryClient.invalidateQueries({
						queryKey: queryKeys.roles.list(),
					});
				}}
				filterFields={[
					{
						label: T()("common.name"),
						key: "name",
						type: "text",
					},
					{
						label: T()("common.description"),
						key: "description",
						type: "text",
					},
					{
						label: T()("common.status"),
						key: "locked",
						type: "checkbox",
						trueLabel: T()("common.status.locked"),
						falseLabel: T()("common.status.unlocked"),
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
						label: T()("common.created.at"),
						key: "createdAt",
					},
				]}
			>
				<RolesList
					state={{
						setOpenCreateRolePanel: setOpenCreateRolePanel,
					}}
				/>
				{/* Modals */}
				<UpsertRoleDrawer
					state={{
						open: openCreateRolePanel(),
						setOpen: setOpenCreateRolePanel,
					}}
				/>
			</Listing.Root>
		</PageLayout.Root>
	);
};

export default RolesPage;
