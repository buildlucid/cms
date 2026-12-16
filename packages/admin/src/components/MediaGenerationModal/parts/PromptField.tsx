import type { JSX } from "@solidjs/web";
import type { ErrorResult, FieldError } from "@types";
import classnames from "classnames";
import { TbOutlineSend } from "solid-icons/tb";
import type { Component } from "solid-js";
import Button from "@/components/Button/Button";
import Field from "@/components/Field/Field";
import { fieldFeedback } from "@/components/Field/utils/field-feedback";
import T from "@/translations";

/** Shows a generation textarea with toolbar controls and a Mod + Enter shortcut to send. */
const PromptField: Component<{
	id: string;
	name: string;
	label: string;
	value: string;
	onChange: (_value: string) => void;
	placeholder?: string;
	rows?: number;
	/** Shown beside the label, such as a character count. */
	hint?: string;
	/** Marks the text invalid and shows the hint as an error, such as a script over its limit. */
	invalid?: boolean;
	errors?: ErrorResult | FieldError;
	/** Shown before the send button, such as the model picker. */
	toolbar?: JSX.Element;
	/** Disable while a generation is running. */
	submitDisabled: boolean;
	onSubmit: () => void;
}> = (props) => {
	// ----------------------------------------
	// Render
	return (
		<Field.Root id={props.id} errors={props.errors}>
			<Field.Label
				end={
					props.hint && (
						<span
							id={`${props.id}-hint`}
							class={classnames(
								"text-xs font-normal tabular-nums",
								props.invalid ? "text-danger" : "text-muted",
							)}
						>
							{props.hint}
						</span>
					)
				}
			>
				{props.label}
			</Field.Label>
			<div class="field-control has-aria-invalid:not-focus-within:border-danger">
				<textarea
					id={props.id}
					name={props.name}
					value={props.value}
					rows={props.rows ?? 3}
					placeholder={props.placeholder}
					class="block w-full resize-none bg-transparent px-2.5 py-2 text-sm placeholder:text-muted focus:outline-hidden"
					{...fieldFeedback({
						id: props.id,
						invalid: props.invalid,
						errors: props.errors,
						"aria-describedby": props.hint ? `${props.id}-hint` : undefined,
					})}
					onInput={(event) => props.onChange(event.currentTarget.value)}
					onKeyDown={(event) => {
						event.stopPropagation();
						if (
							!event.isComposing &&
							(event.metaKey || event.ctrlKey) &&
							event.key === "Enter"
						) {
							event.preventDefault();
							if (!event.repeat && !props.submitDisabled) props.onSubmit();
						}
					}}
				/>
				<div class="flex min-w-0 items-center justify-between gap-2 px-2 pb-2">
					{props.toolbar}
					<Button
						type="submit"
						variant="secondary"
						size="xs"
						class="shrink-0"
						disabled={props.submitDisabled}
					>
						<TbOutlineSend size={14} aria-hidden="true" />
						{T()("ai.media.generate.modal.generate")}
					</Button>
				</div>
			</div>
			<Field.Error />
		</Field.Root>
	);
};

export default PromptField;
