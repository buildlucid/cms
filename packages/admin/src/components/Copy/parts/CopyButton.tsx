import classNames from "classnames";
import { TbOutlineCheck, TbOutlineCopy } from "solid-icons/tb";
import { type Component, Show, createUniqueId } from "solid-js";
import T from "@/translations";
import { createCopy } from "../copyValue";

export interface CopyButtonProps {
	value: string;
	/** Text shown instead of the value. */
	label?: string;
	/** A full reference when the visible label is shortened. */
	title?: string;
	class?: string;
}

/** Text that copies the value when clicked. */
export const CopyButton: Component<CopyButtonProps> = (props) => {
	// ----------------------------------------
	// State
	const descriptionId = createUniqueId();
	const [copied, copy] = createCopy(() => props.value);

	// ----------------------------------------
	// Render
	return (
		<button
			data-copy-button
			title={props.title}
			aria-describedby={descriptionId}
			type="button"
			onClick={(e) => {
				e.stopPropagation();
				void copy();
			}}
			class={classNames(
				"inline-flex min-h-6 max-w-full items-center gap-1.5 rounded-sm text-ui transition-colors focus-ring pointer-coarse:min-h-9",
				{
					"text-body hover:text-primary-hover": !copied(),
					"text-success": copied(),
				},
				props.class,
			)}
		>
			<Show
				when={copied()}
				fallback={
					<TbOutlineCopy
						class="shrink-0 text-icon"
						aria-hidden="true"
						size={14}
					/>
				}
			>
				<TbOutlineCheck class="shrink-0" aria-hidden="true" size={14} />
			</Show>
			<span class="truncate">
				{props.label || props.value || T()("common.copy.value")}
			</span>
			<span id={descriptionId} hidden>
				{T()("actions.copy.to.clipboard")}
			</span>
		</button>
	);
};
