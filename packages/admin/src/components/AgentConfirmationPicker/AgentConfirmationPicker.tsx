import { dynamic } from "@solidjs/web";
import type { AgentConfirmationMode } from "@types";
import {
	TbOutlineShieldHalf,
	TbOutlineShieldBolt,
	TbOutlineShieldQuestion,
} from "solid-icons/tb";
import { type Component, For, Show, createUniqueId } from "solid-js";
import { composerLabelTriggerClasses } from "@/components/ComposerTriggerLabel/classes";
import ComposerTriggerLabel from "@/components/ComposerTriggerLabel/ComposerTriggerLabel";
import Menu from "@/components/Menu/Menu";
import Tooltip from "@/components/Tooltip/Tooltip";
import T from "@/translations";

const modes = [
	"confirm-all",
	"tool-defaults",
	"automatic",
] as const satisfies readonly AgentConfirmationMode[];

const triggerClasses = `${composerLabelTriggerClasses} @max-lg/composer:w-8 @max-lg/composer:shrink-0 pointer-coarse:@max-lg/composer:w-9`;
const icons = {
	"confirm-all": TbOutlineShieldQuestion,
	"tool-defaults": TbOutlineShieldHalf,
	automatic: TbOutlineShieldBolt,
} as const;

/** Chooses the next run's confirmation policy without changing any run that has already started. */
const AgentConfirmationPicker: Component<{
	value: AgentConfirmationMode;
	disabled?: boolean;
	routine?: { onEdit: () => void; disabled: boolean };
	onChange: (mode: AgentConfirmationMode) => void;
}> = (props) => {
	// ----------------------------------------
	// State
	const descriptionId = createUniqueId();

	// ----------------------------------------
	// Memos
	const Icon = dynamic(() => icons[props.value]);

	// ----------------------------------------
	// Render
	return (
		<Show
			when={props.routine}
			fallback={
				<Menu.Root placement="top-start">
					<Menu.Trigger
						class={triggerClasses}
						aria-label={`${T()("agent.confirmation.mode.label")}, ${T()(`agent.confirmation.mode.${props.value}`)}`}
						aria-describedby={descriptionId}
						disabled={props.disabled}
					>
						<ComposerTriggerLabel
							collapse
							icon={<Icon size={16} />}
							label={T()(`agent.confirmation.mode.${props.value}`)}
						/>
					</Menu.Trigger>
					<span hidden id={descriptionId}>
						{T()("agent.confirmation.mode.hint")}
					</span>
					<Menu.Content>
						<For each={modes}>
							{(mode) => (
								<Menu.Item
									textValue={T()(`agent.confirmation.mode.${mode}`)}
									selected={props.value === mode}
									onSelect={() => props.onChange(mode)}
								>
									<span class="block">
										{T()(`agent.confirmation.mode.${mode}`)}
									</span>
									<span class="block text-xs text-muted whitespace-normal">
										{T()(`agent.confirmation.mode.${mode}.description`)}
									</span>
								</Menu.Item>
							)}
						</For>
					</Menu.Content>
				</Menu.Root>
			}
		>
			{(routine) => (
				<Tooltip
					type="button"
					class={triggerClasses}
					content={T()("agent.routine.confirmations.open")}
					aria-label={`${T()("agent.routine.confirmations.open")}, ${T()("agent.confirmation.mode.tool-defaults")}`}
					disabled={routine().disabled}
					onClick={() => routine().onEdit()}
				>
					<ComposerTriggerLabel
						collapse
						icon={<TbOutlineShieldHalf size={16} />}
						label={T()("agent.confirmation.mode.tool-defaults")}
						chevron="right"
					/>
				</Tooltip>
			)}
		</Show>
	);
};

export default AgentConfirmationPicker;
