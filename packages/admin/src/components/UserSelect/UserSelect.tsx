import { TbOutlineUser } from "solid-icons/tb";
import { type Component, Show } from "solid-js";
import MissingValue from "@/components/MissingValue/MissingValue";
import ReferenceRow, {
	MissingReference,
} from "@/components/ReferenceField/parts/ReferenceRow";
import ReferenceField, {
	type ReferenceFieldProps,
} from "@/components/ReferenceField/ReferenceField";
import UserDisplay from "@/components/UserDisplay/UserDisplay";
import pageBuilderModalsStore from "@/store/pageBuilderModalsStore/pageBuilderModalsStore";
import T from "@/translations";
import helpers from "@/utils/helpers";
import type { UserRelationRef } from "@/utils/relation-field-helpers";

type UserSelectProps = ReferenceFieldProps<UserRelationRef>;

export const UserSelect: Component<UserSelectProps> = (props) => {
	// ----------------------------------------
	// Functions
	const openPicker = () => {
		if (props.disabled || props.canBrowse === false) return;
		pageBuilderModalsStore.open("userSelect", {
			data: {
				multiple: props.multiple,
				maxItems: props.maxItems,
				selected: props.value,
				selectedRefs: props.refs(),
			},
			onCallback: (selection) =>
				props.onChange(selection.value, selection.refs),
		});
	};

	// ----------------------------------------
	// Render
	return (
		<ReferenceField
			{...props}
			icon={TbOutlineUser}
			selectLabel={T()("users.select.action")}
			onSelect={openPicker}
		>
			{(id, ref, row) => (
				<Show
					when={ref()}
					fallback={
						<MissingReference row={row} label={T()("common.user")} id={id} />
					}
				>
					{(user) => {
						const name = () => helpers.formatUserName(user(), "name");
						const username = () => user().username;
						return (
							<ReferenceRow row={row}>
								<div class="flex min-w-0 flex-1 items-center gap-2.5">
									<div aria-hidden="true">
										<UserDisplay user={user()} variant="icon" size="md" />
									</div>
									<div class="min-w-0">
										<div class="flex min-w-0 flex-wrap items-baseline gap-x-1.5">
											<p
												class="line-clamp-2 wrap-anywhere text-sm font-medium text-title"
												title={name()}
											>
												{name() || <MissingValue />}
											</p>
											<Show
												when={
													username() &&
													username() !== name() &&
													username() !== user().email
												}
											>
												<span
													class="truncate text-xs text-muted"
													title={username() ?? undefined}
												>
													@{username()}
												</span>
											</Show>
										</div>
										<Show when={user().email && user().email !== name()}>
											<p
												class="truncate text-xs text-muted"
												title={user().email ?? undefined}
											>
												{user().email}
											</p>
										</Show>
									</div>
								</div>
							</ReferenceRow>
						);
					}}
				</Show>
			)}
		</ReferenceField>
	);
};
