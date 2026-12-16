import type { DocumentVersionType } from "@types";
import { type Accessor, type Component, createMemo, For, Show } from "solid-js";
import ActionIcon, {
	type ActionIconName,
} from "@/components/ActionIcon/ActionIcon";
import Menu from "@/components/Menu/Menu";
import SplitButton from "@/components/SplitButton/SplitButton";
import StatusIndicator from "@/components/StatusIndicator/StatusIndicator";
import T from "@/translations";
import spawnToast from "@/utils/spawn-toast";

export interface PublishTriggerOption {
	label: string;
	value: Exclude<DocumentVersionType, "revision">;
	route: string;
	action?: "publish" | "compose";
	permission?: boolean;
	disabled?: boolean;
	disabledToast?: {
		title: string;
		message?: string;
		status?: "success" | "error" | "warning" | "info";
		duration?: number;
	};
	status?: {
		isPublished?: boolean;
		upToDate?: boolean;
	};
}

/** An alternative to saving, listed in the menu above the request options. */
export interface PublishTriggerAction {
	label: string;
	icon: ActionIconName;
	onSelect: () => void;
	disabled?: boolean;
}

export const PublishTrigger: Component<{
	options: Accessor<PublishTriggerOption[]>;
	onSelect: (option: PublishTriggerOption) => void;
	/** Alternatives to saving, eg. requesting a new document instead of creating it. */
	actions?: PublishTriggerAction[];
	onSave: () => void;
	/** Defaults to Save. */
	saveLabel?: string;
	saveDisabled?: boolean;
	savePermission?: boolean;
	loading?: boolean;
}> = (props) => {
	// ----------------------------------------
	// Memos
	const hasOptions = createMemo(
		() => props.options().length > 0 || (props.actions?.length ?? 0) > 0,
	);

	// ----------------------------------------
	// Functions
	const spawnDisabledToast = (option: PublishTriggerOption) => {
		if (!option.disabledToast) return;

		spawnToast({
			...option.disabledToast,
			status: option.disabledToast.status ?? "warning",
		});
	};

	// ----------------------------------------
	// Render
	const renderMenu = () => (
		<>
			<For each={props.actions}>
				{(action) => (
					<Menu.Item
						textValue={action.label}
						icon={<ActionIcon icon={action.icon} />}
						unavailable={action.disabled === true || props.loading}
						onSelect={() => {
							if (action.disabled === true || props.loading) return;
							action.onSelect();
						}}
					>
						{action.label}
					</Menu.Item>
				)}
			</For>
			<Show
				when={(props.actions?.length ?? 0) > 0 && props.options().length > 0}
			>
				<Menu.Separator />
			</Show>
			<For each={props.options()}>
				{(option) => (
					<Menu.Item
						textValue={option.label}
						unavailable={option.disabled === true || props.loading}
						onSelect={() => {
							if (option.disabled === true) {
								spawnDisabledToast(option);
								return;
							}
							if (props.loading) return;
							if (option.permission === false) {
								spawnToast({
									title: T()("toasts.common.no.permission.title"),
									message: T()("toasts.common.no.permission.message"),
									status: "warning",
								});
								return;
							}
							props.onSelect(option);
						}}
						end={
							<StatusIndicator
								variant={
									option.status?.isPublished === false
										? "danger-subtle"
										: option.status?.isPublished === true &&
											  option.status?.upToDate === true
											? "success-subtle"
											: option.status?.isPublished === true &&
												  option.status?.upToDate === false
												? "warning-subtle"
												: "neutral-subtle"
								}
								label={
									option.status?.isPublished === true &&
									option.status?.upToDate === true
										? T()("documents.publish.status.up.to.date")
										: option.status?.isPublished === true &&
											  option.status?.upToDate === false
											? T()("documents.publish.status.out.of.date")
											: T()("common.status.unpublished")
								}
							/>
						}
					>
						{T()("documents.publish.to")} {option.label}
					</Menu.Item>
				)}
			</For>
		</>
	);

	return (
		<SplitButton
			size="sm"
			variant="secondary"
			label={props.saveLabel ?? T()("common.save")}
			onClick={() => props.onSave()}
			disabled={props.saveDisabled}
			permission={props.savePermission}
			loading={props.loading}
			menuLabel={T()("documents.publish.options")}
			menu={hasOptions() ? renderMenu : undefined}
		/>
	);
};
