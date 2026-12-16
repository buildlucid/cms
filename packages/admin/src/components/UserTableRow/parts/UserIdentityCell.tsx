import type { User } from "@types";
import type { Component } from "solid-js";
import MissingValue from "@/components/MissingValue/MissingValue";
import Table from "@/components/Table/Table";
import UserDisplay from "@/components/UserDisplay/UserDisplay";

interface UserIdentityCellProps {
	column?: string;
	user: User;
	username: string;
}

const UserIdentityCell: Component<UserIdentityCellProps> = (props) => {
	// ----------------------------------
	// Render
	return (
		<Table.Cell column={props.column} minWidth={260}>
			<div class="flex min-w-0 items-center gap-2.5">
				<span aria-hidden="true">
					<UserDisplay user={props.user} variant="icon" size="sm" />
				</span>
				<div class="flex min-w-0 flex-col gap-0.5">
					<span class="truncate text-sm text-title" title={props.username}>
						{props.username || <MissingValue />}
					</span>
					<span class="truncate text-xs text-muted" title={props.user.email}>
						{props.user.email || <MissingValue />}
					</span>
				</div>
			</div>
		</Table.Cell>
	);
};

export default UserIdentityCell;
