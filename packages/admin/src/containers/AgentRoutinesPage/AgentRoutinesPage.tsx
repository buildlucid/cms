import { useQueryClient } from "@tanstack/solid-query";
import { type Component, createMemo, createSignal } from "solid-js";
import AgentRoutineList from "@/components/AgentRoutineList/AgentRoutineList";
import CreateMenu, {
	type CreateMenuAction,
} from "@/components/CreateMenu/CreateMenu";
import type { FilterField } from "@/components/FilterPanel/FilterPanel";
import Listing from "@/components/Listing/Listing";
import PageLayout from "@/components/PageLayout/PageLayout";
import UpsertAgentRoutineDrawer from "@/components/UpsertAgentRoutineDrawer/UpsertAgentRoutineDrawer";
import { usePageTitle } from "@/hooks/usePageTitle/usePageTitle";
import useQueryState, {
	numberFilter,
	sort,
	textFilter,
} from "@/hooks/useQueryState/useQueryState";
import { queryKeys } from "@/services/query-keys";
import T from "@/translations";
import { getAgentAccess } from "@/utils/agent-access";

const AgentRoutinesPage: Component = () => {
	// ----------------------------------------
	// State & Hooks
	usePageTitle(
		() => `${T()("routes.agent.routines")} · ${T()("routes.agent.title")}`,
	);
	const queryClient = useQueryClient();
	const [createOpen, setCreateOpen] = createSignal(false);
	const searchParams = useQueryState({
		mode: "url",
		schema: {
			filters: {
				label: textFilter(),
				agentKey: textFilter(),
				ownerId: numberFilter(),
			},
			sorts: {
				label: sort({ defaultValue: "asc" }),
				createdAt: sort(),
				updatedAt: sort(),
			},
		},
		singleSort: true,
	});

	// ----------------------------------------
	// Memos
	const canCreate = createMemo(() => getAgentAccess().ownRoutines.length > 0);
	const createActions = createMemo<CreateMenuAction[]>(() =>
		canCreate()
			? [
					{
						type: "button",
						label: T()("agent.routine.create"),
						onClick: () => setCreateOpen(true),
					},
				]
			: [],
	);
	const filterFields = createMemo(() => {
		const agents = getAgentAccess("history").routines;
		const fields: FilterField[] = [
			{ label: T()("common.name"), key: "label", type: "text" },
		];
		if (getAgentAccess("history").manageAllRoutines) {
			fields.push({
				label: T()("agent.routine.owner"),
				key: "ownerId",
				type: "user",
			});
		}
		if (agents.length > 1) {
			fields.push({
				label: T()("agent.select.label"),
				key: "agentKey",
				type: "select",
				options: agents.map((agent) => ({
					value: agent.key,
					label: agent.label,
				})),
			});
		}
		return fields;
	});

	// ----------------------------------------
	// Render
	return (
		<PageLayout.Root>
			<Listing.Root
				title={T()("routes.agent.routines")}
				description={T()("routes.agent.routines.description")}
				actions={<CreateMenu actions={createActions()} />}
				queryState={searchParams}
				onRefresh={() =>
					queryClient.invalidateQueries({
						queryKey: queryKeys.agent.routines(),
					})
				}
				filterFields={filterFields()}
				sorts={[
					{ label: T()("common.name"), key: "label" },
					{ label: T()("common.created.at"), key: "createdAt" },
					{ label: T()("common.updated.at"), key: "updatedAt" },
				]}
			>
				<AgentRoutineList />
			</Listing.Root>
			<UpsertAgentRoutineDrawer
				state={{ open: createOpen(), setOpen: setCreateOpen }}
			/>
		</PageLayout.Root>
	);
};

export default AgentRoutinesPage;
