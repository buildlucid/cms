import type { JSX } from "@solidjs/web";
import type { ErrorResult, FieldError } from "@types";
import classnames from "classnames";
import { TbOutlineSearch } from "solid-icons/tb";
import { type Component, createMemo, createSignal, omit, Show } from "solid-js";
import Field from "@/components/Field/Field";
import { fieldFeedback } from "@/components/Field/utils/field-feedback";
import PasswordVisibilityButton from "@/components/Input/parts/PasswordVisibilityButton";

export type InputType =
	| "text"
	| "color"
	| "email"
	| "password"
	| "number"
	| "url"
	| "tel"
	| "search"
	| "date"
	| "datetime-local"
	| "time";

export interface InputProps extends Omit<
	JSX.InputHTMLAttributes<HTMLInputElement>,
	"id" | "name" | "type" | "value" | "onChange" | "onInput" | "class"
> {
	id: string;
	name: string;
	type: InputType;
	value: string;
	onChange: (_value: string) => void;
	label?: string;
	description?: string;
	/** Help text shown in a tooltip beside the input. */
	tooltip?: string;
	errors?: ErrorResult | FieldError;
	labelStart?: JSX.Element;
	labelEnd?: JSX.Element;
	/** Layout and spacing on the field wrapper. */
	class?: string;
	required?: boolean;
	disabled?: boolean;
}

/**
 * A text input with a label, description and validation errors. Other input
 * attributes are passed to the `<input>`.
 *
 * @example
 * ```tsx
 * import { Input } from "@lucidcms/admin/components";
 * import { useTranslation } from "@lucidcms/admin/hooks";
 *
 * const { t } = useTranslation();
 *
 * return (
 * 	<Input
 * 		id="email"
 * 		name="email"
 * 		type="email"
 * 		label={t("common.email")}
 * 		value={email()}
 * 		onChange={setEmail}
 * 		required
 * 	/>
 * );
 * ```
 */
const Input: Component<InputProps> = (props) => {
	// ----------------------------------------
	// State & Hooks
	const rest = omit(
		props,
		"id",
		"name",
		"type",
		"value",
		"onChange",
		"label",
		"description",
		"tooltip",
		"errors",
		"labelStart",
		"labelEnd",
		"class",
	);
	const [passwordVisible, setPasswordVisible] = createSignal(false);

	// ----------------------------------------
	// Memos
	const inputType = createMemo(() => {
		if (props.type === "password" && passwordVisible()) return "text";
		return props.type;
	});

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
			<Field.Label
				tooltip={props.tooltip}
				start={props.labelStart}
				end={props.labelEnd}
			>
				{props.label}
			</Field.Label>
			<div class="relative">
				<input
					{...rest}
					data-input-control
					id={props.id}
					name={props.name}
					type={inputType()}
					value={props.value}
					class={classnames("field-control h-9", {
						"ps-9": props.type === "search",
						"ps-2.5": props.type !== "search",
						"pe-9": props.type === "password",
						"pe-2.5": props.type !== "password",
					})}
					{...fieldFeedback(props)}
					onInput={(event) => props.onChange(event.currentTarget.value)}
				/>
				<Show when={props.type === "search"}>
					<TbOutlineSearch
						size={16}
						aria-hidden="true"
						class="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-icon"
					/>
				</Show>
				<Show when={props.type === "password"}>
					<PasswordVisibilityButton
						visible={passwordVisible()}
						disabled={props.disabled}
						onToggle={() => setPasswordVisible(!passwordVisible())}
					/>
				</Show>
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

export default Input;
