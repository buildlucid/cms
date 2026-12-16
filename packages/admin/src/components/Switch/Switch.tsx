import type { JSX } from "@solidjs/web";
import type { ErrorResult, FieldError } from "@types";
import classnames from "classnames";
import { type Component, omit, Show } from "solid-js";
import Field from "@/components/Field/Field";
import { fieldFeedback } from "@/components/Field/utils/field-feedback";
import T from "@/translations";

export interface SwitchProps extends JSX.AriaAttributes {
	id: string;
	name?: string;
	value: boolean;
	onChange: (_value: boolean) => void;
	label?: string;
	description?: string;
	/** Help text shown in a tooltip beside the label. */
	tooltip?: string;
	/** @default "Yes" */
	trueLabel?: string;
	/** @default "No" */
	falseLabel?: string;
	errors?: ErrorResult | FieldError;
	required?: boolean;
	disabled?: boolean;
	labelStart?: JSX.Element;
	/** Applied to the field. Target `[data-switch-control]` for the switch. */
	class?: string;
}

/**
 * A switch for turning a setting on or off, with a label, description and
 * validation errors.
 *
 * @example
 * ```tsx
 * import { Switch } from "@lucidcms/admin/components";
 * import { useTranslation } from "@lucidcms/admin/hooks";
 *
 * const { t } = useTranslation();
 *
 * return (
 * 	<Switch
 * 		id="enabled"
 * 		name="enabled"
 * 		label={t("common.status.enabled")}
 * 		value={enabled()}
 * 		onChange={setEnabled}
 * 	/>
 * );
 * ```
 */
const Switch: Component<SwitchProps> = (props) => {
	// ----------------------------------------
	// State & Hooks
	const ariaProps = omit(
		props,
		"id",
		"name",
		"value",
		"onChange",
		"label",
		"description",
		"tooltip",
		"trueLabel",
		"falseLabel",
		"errors",
		"required",
		"disabled",
		"labelStart",
		"class",
	);

	// ----------------------------------------
	// Render
	return (
		<Field.Root
			id={props.id}
			required={props.required}
			disabled={props.disabled}
			errors={props.errors}
			class={props.class}
		>
			<Show when={props.label !== undefined || props.tooltip !== undefined}>
				<Field.Label start={props.labelStart} tooltip={props.tooltip}>
					{props.label}
				</Field.Label>
			</Show>
			<div
				data-switch-control
				class={classnames(
					"relative grid w-fit min-h-9 pointer-coarse:min-h-10 max-w-full grid-cols-2 items-center rounded-md border border-border bg-input p-0.5 text-center text-sm text-subtitle transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus",
					{ "opacity-60": props.disabled, "border-danger": props.errors },
				)}
			>
				<input
					{...ariaProps}
					{...fieldFeedback(props)}
					aria-checked={props.value ? "true" : "false"}
					role="switch"
					type="checkbox"
					id={props.id}
					name={props.name}
					checked={props.value}
					onChange={(event) => props.onChange(event.currentTarget.checked)}
					disabled={props.disabled}
					class="peer absolute inset-0 z-10 size-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
				/>
				<span
					aria-hidden="true"
					class="absolute inset-y-0.5 start-0.5 w-[calc(50%-0.125rem)] rounded-sm bg-secondary forced-colors:border motion-safe:transition-[translate,background-color] peer-enabled:peer-hover:bg-secondary-hover peer-checked:translate-x-full rtl:peer-checked:-translate-x-full"
				/>
				<span
					aria-hidden="true"
					class="relative min-w-0 px-2.5 py-1 wrap-anywhere text-secondary-foreground transition-colors peer-checked:text-subtitle"
				>
					{props.falseLabel || T()("common.no")}
				</span>
				<span
					aria-hidden="true"
					class="relative min-w-0 px-2.5 py-1 wrap-anywhere transition-colors peer-checked:text-secondary-foreground"
				>
					{props.trueLabel || T()("common.yes")}
				</span>
			</div>
			<Field.Error />
			<Show when={props.description}>
				{(description) => (
					<Field.Description>{description()}</Field.Description>
				)}
			</Show>
		</Field.Root>
	);
};

export default Switch;
