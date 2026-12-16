import { TbOutlineRepeat } from "solid-icons/tb";
import { type Component, Show } from "solid-js";
import ActionMenu from "@/components/ActionMenu/ActionMenu";
import Button from "@/components/Button/Button";
import T from "@/translations";

const AgentChatActions: Component<{
	compact: boolean;
	routineCard?: { open: boolean; onToggle: () => void };
	runRoutine?: { disabled: boolean; onRun: () => void };
	details?: { open: boolean; onToggle: () => void };
	onRename: () => void;
	onDelete: () => void;
}> = (props) => {
	// ----------------------------------------
	// Render
	return (
		<>
			<Show when={!props.compact && props.routineCard}>
				{(card) => (
					<Button
						size="xs"
						shape="square"
						variant={card().open ? "outline" : "ghost"}
						aria-pressed={card().open ? "true" : "false"}
						aria-label={T()("agent.routine.card.toggle")}
						tooltip={T()("agent.routine.card.toggle")}
						onClick={() => card().onToggle()}
					>
						<TbOutlineRepeat size={12} />
					</Button>
				)}
			</Show>
			<ActionMenu
				variant="ghost"
				actions={[
					{
						label: T()("agent.chat.details.toggle"),
						type: props.compact ? "button" : "checkbox",
						icon: "info",
						show: props.details !== undefined,
						checked: props.details?.open,
						onClick: props.details?.onToggle,
					},
					{
						label: T()("agent.routine.card.toggle"),
						type: "button",
						icon: "clock",
						show: props.compact && !!props.routineCard,
						onClick: props.routineCard?.onToggle,
					},
					{
						label: T()("agent.routine.run.now"),
						type: "button",
						icon: "rotate",
						show: props.runRoutine !== undefined,
						disabled: props.runRoutine?.disabled,
						onClick: () => props.runRoutine?.onRun(),
					},
					{
						label: T()("common.rename"),
						type: "button",
						icon: "pen",
						onClick: () => props.onRename(),
					},
					{
						label: T()("common.delete"),
						type: "button",
						icon: "trash",
						variant: "danger",
						onClick: () => props.onDelete(),
					},
				]}
			/>
		</>
	);
};

export default AgentChatActions;
