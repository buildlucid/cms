import { TbOutlineTrash } from "solid-icons/tb";
import { type Component, Show } from "solid-js";
import { getButtonClasses } from "@/components/Button/classes";
import Tooltip from "@/components/Tooltip/Tooltip";
import T from "@/translations";

const ShowDeletedToggle: Component<{
	value: boolean;
	onChange: (_value: boolean) => void;
	variant?: "outline" | "listing";
}> = (props) => {
	// ----------------------------------------
	// Memos
	const listing = () => props.variant === "listing";
	const label = () =>
		props.value ? T()("actions.hide.deleted") : T()("actions.show.deleted");

	// ----------------------------------------
	// Render
	return (
		<Tooltip
			type="button"
			class={
				listing()
					? "listing-control aria-pressed:text-danger-low-foreground"
					: getButtonClasses({
							variant: props.value ? "danger" : "outline",
							size: "sm",
							shape: props.value ? "standard" : "square",
						})
			}
			aria-pressed={props.value ? "true" : "false"}
			aria-label={label()}
			content={label()}
			onClick={() => props.onChange(!props.value)}
		>
			<TbOutlineTrash size={14} />
			<Show when={listing() || props.value}>
				<span class={listing() ? "@max-lg/header:hidden" : "ms-2"}>
					{label()}
				</span>
			</Show>
		</Tooltip>
	);
};

export default ShowDeletedToggle;
