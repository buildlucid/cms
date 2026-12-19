import type { JSX } from "@solidjs/web";
import type { ErrorResult, FieldError } from "@types";
import { type Component, Show } from "solid-js";
import Field from "@/components/Field/Field";
import CheckboxControl from "./parts/CheckboxControl";

/**
 * The button variants draw the checkbox as a box that lines up with buttons.
 */
export type CheckboxVariant =
	| "default"
	| "button"
	| "button-primary"
	| "button-secondary"
	| "button-danger";

export interface CheckboxProps extends JSX.AriaAttributes {
	id: string;
	name?: string;
	value: boolean;
	onChange: (_value: boolean) => void;
	onKeyDown?: (event: KeyboardEvent) => void;
	/** Shows a dash instead of a tick, such as when only some of a group is selected. */
	indeterminate?: boolean;
	label?: string;
	/** @default "default" */
	variant?: CheckboxVariant;
	labelStart?: JSX.Element;
	description?: string;
	tooltip?: string;
	errors?: ErrorResult | FieldError;
	required?: boolean;
	disabled?: boolean;
	/** Layout and spacing on the field wrapper. */
	class?: string;
}

/**
 * A checkbox with a label, description and validation errors.
 *
 * @example
 * ```tsx
 * import { Checkbox } from "@lucidcms/admin/components";
 * import { useTranslation } from "@lucidcms/admin/hooks";
 *
 * const { t } = useTranslation();
 *
 * return (
 * 	<Checkbox
 * 		id="notify"
 * 		label={t("notify.on.publish")}
 * 		value={notify()}
 * 		onChange={setNotify}
 * 	/>
 * );
 * ```
 */
const Checkbox: Component<CheckboxProps> = (props) => {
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
			<CheckboxControl {...props} />
			<Field.Error />
			<Show when={props.description}>
				{(description) => (
					<Field.Description>{description()}</Field.Description>
				)}
			</Show>
		</Field.Root>
	);
};

export default Checkbox;
