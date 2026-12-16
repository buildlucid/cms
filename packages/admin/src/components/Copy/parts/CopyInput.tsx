import classNames from "classnames";
import { TbOutlineCheck, TbOutlineCopy } from "solid-icons/tb";
import { type Component, Show, createUniqueId } from "solid-js";
import Button from "@/components/Button/Button";
import T from "@/translations";
import { createCopy } from "../copyValue";

export interface CopyInputProps {
	value: string;
	/** Accessible label for the input. */
	label?: string;
	class?: string;
}

/** A read-only input with a copy button. */
export const CopyInput: Component<CopyInputProps> = (props) => {
	// ----------------------------------------
	// State
	const descriptionId = createUniqueId();
	const [copied, copy] = createCopy(() => props.value);

	// ----------------------------------------
	// Render
	return (
		<div
			data-copy-input
			class={classNames(
				"flex h-9 w-full min-w-0 items-center gap-1 rounded-md border field-border bg-input ps-2.5 pe-1 focus-field pointer-coarse:h-10",
				props.class,
			)}
		>
			<input
				class="h-full min-w-0 flex-1 bg-transparent text-sm text-title focus:outline-hidden"
				type="text"
				value={props.value}
				readonly
				aria-label={props.label ?? T()("common.copy.value")}
			/>
			<Button
				type="button"
				shape="square"
				size="xs"
				variant="toolbar"
				onClick={() => void copy()}
				aria-label={T()("actions.copy.to.clipboard")}
				aria-describedby={props.label ? descriptionId : undefined}
				tooltip={T()("actions.copy.to.clipboard")}
			>
				<Show
					when={copied()}
					fallback={<TbOutlineCopy size={14} aria-hidden="true" />}
				>
					<TbOutlineCheck size={14} class="text-success" aria-hidden="true" />
				</Show>
			</Button>
			<Show when={props.label}>
				<span hidden id={descriptionId}>
					{props.label}
				</span>
			</Show>
		</div>
	);
};
