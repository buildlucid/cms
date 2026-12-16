import { type Component, For, Show } from "solid-js";
import MissingValue from "@/components/MissingValue/MissingValue";
import TableCell from "@/components/Table/parts/TableCell";
import TableValueList from "@/components/Table/parts/TableValueList";
import UserDisplay, {
	type UserDisplayUser,
} from "@/components/UserDisplay/UserDisplay";
import T from "@/translations";
import helpers from "@/utils/helpers";

export type TableUserStackUser = UserDisplayUser & { id?: number | null };

const TableUserStackCell: Component<{
	users: TableUserStackUser[];
	column?: string;
	minWidth?: number;
	maxVisible?: number;
}> = (props) => {
	// ----------------------------------
	// Memos
	const limit = () => props.maxVisible ?? 4;

	// ----------------------------------
	// Functions
	const displayName = (user: TableUserStackUser) => {
		return helpers.formatUserName(user, "name") || T()("common.unknown");
	};

	// ----------------------------------
	// Render
	return (
		<TableCell column={props.column} minWidth={props.minWidth ?? 180}>
			<Show when={props.users.length > 0} fallback={<MissingValue />}>
				<div class="flex min-w-0 items-center gap-2">
					<div class="flex shrink-0 -space-x-2" aria-hidden="true">
						<For each={props.users.slice(0, limit())}>
							{(user) => (
								<span class="rounded-full ring-card not-only:ring-2">
									<UserDisplay user={user} variant="icon" size="xs" />
								</span>
							)}
						</For>
					</div>
					<TableValueList
						labels={props.users.map(displayName)}
						limit={limit()}
					/>
				</div>
			</Show>
		</TableCell>
	);
};

export default TableUserStackCell;
