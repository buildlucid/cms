import { TbOutlineChevronDown, TbOutlineTool } from "solid-icons/tb";
import { type Component, createMemo, createSignal, Show } from "solid-js";
import Button from "@/components/Button/Button";
import DetailsList from "@/components/DetailsList/DetailsList";
import T from "@/translations";
import { groupTools } from "@/utils/agent-tools";

interface ToolGroupsRevealProps {
	/** Tool keys, like `lucid_documents_find`. */
	keys: string[];
}

/** A tool count that reveals the tools grouped by resource, one row each, so long tool lists stay out of the way. */
const ToolGroupsReveal: Component<ToolGroupsRevealProps> = (props) => {
	// ----------------------------------------
	// State & Hooks
	const [open, setOpen] = createSignal(false);

	// ----------------------------------------
	// Memos
	const items = createMemo(() =>
		groupTools(props.keys).map((group) => ({
			label: group.label,
			value: group.actions.join(", "),
		})),
	);

	// ----------------------------------------
	// Render
	return (
		<div>
			<Button
				variant="outline"
				size="xs"
				aria-expanded={open() ? "true" : "false"}
				onClick={() => setOpen(!open())}
			>
				<TbOutlineTool size={13} class="text-icon" aria-hidden="true" />
				{T()(
					props.keys.length === 1 ? "system.tool.count" : "system.tools.count",
					{
						count: props.keys.length,
					},
				)}
				<TbOutlineChevronDown
					size={12}
					aria-hidden="true"
					class={["text-icon", { "rotate-180": open() }]}
				/>
			</Button>
			<Show when={open()}>
				<DetailsList
					layout="columns"
					variant="card"
					padding="sm"
					items={items()}
					class="mt-3"
				/>
			</Show>
		</div>
	);
};

export default ToolGroupsReveal;
