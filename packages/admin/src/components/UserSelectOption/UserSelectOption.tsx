import { type Component, Show } from "solid-js";
import RemoveValueButton from "@/components/SelectMultiple/parts/RemoveValueButton";
import UserDisplay, {
	type UserDisplayUser,
} from "@/components/UserDisplay/UserDisplay";

const UserSelectOption: Component<{
	user: UserDisplayUser;
	label: string;
	removeValue?: () => void;
}> = (props) => {
	// ----------------------------------
	// Memos
	const username = () => props.user.username ?? props.user.email;
	const detail = () => (username() !== props.label ? username() : undefined);

	// ----------------------------------
	// Render
	return (
		<span class="flex min-w-0 w-full items-center gap-2">
			<span aria-hidden="true" class="shrink-0">
				<UserDisplay
					user={{ ...props.user, username: username() ?? props.label }}
					variant="icon"
					size="xs"
				/>
			</span>
			<span class="min-w-0">
				<span class="block truncate">{props.label}</span>
				<Show when={detail()}>
					<span class="block truncate text-xs text-muted">{detail()}</span>
				</Show>
			</span>
			<Show when={props.removeValue}>
				{(removeValue) => (
					<RemoveValueButton
						label={detail() ? `${props.label} (${detail()})` : props.label}
						onRemove={removeValue()}
					/>
				)}
			</Show>
		</span>
	);
};

export default UserSelectOption;
