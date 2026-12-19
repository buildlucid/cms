import type { JSX } from "@solidjs/web";
import type { ErrorResult, FieldError } from "@types";
import classnames from "classnames";
import {
	type Component,
	createMemo,
	createSignal,
	onSettled,
	Show,
} from "solid-js";
import { fieldFeedback } from "@/components/Field/utils/field-feedback";
import { FieldFeedback } from "@/components/FieldFeedback/FieldFeedback";
import { FormLabel } from "@/components/FormLabel/FormLabel";
import PasswordVisibilityButton from "@/components/Input/parts/PasswordVisibilityButton";

export const InsetLabelInput: Component<{
	id: string;
	value: string;
	onChange: (_value: string) => void;
	type: string;
	name: string;
	copy?: {
		label?: string;
		placeholder?: string;
		describedBy?: string;
		tooltip?: string;
	};
	onBlur?: () => void;
	/** Focuses the input on mount on devices with a fine pointer. */
	autofocus?: boolean;
	onKeyUp?: (_e: KeyboardEvent) => void;
	autoComplete?: string;
	inputMode?: JSX.HTMLAttributes<HTMLInputElement>["inputmode"];
	required?: boolean;
	disabled?: boolean;
	errors?: ErrorResult | FieldError;
	localized?: boolean;
	altLocaleError?: boolean;
	fieldColumnIsMissing?: boolean;
}> = (props) => {
	// ----------------------------------------
	// State & Hooks
	const [inputFocus, setInputFocus] = createSignal(false);
	const [passwordVisible, setPasswordVisible] = createSignal(false);
	let input: HTMLInputElement | undefined;

	// ----------------------------------------
	// Memos
	const inputType = createMemo(() => {
		if (props.type === "password" && passwordVisible()) return "text";
		return props.type;
	});

	// ----------------------------------------
	// Effects
	onSettled(() => {
		if (props.autofocus && window.matchMedia("(pointer: fine)").matches) {
			input?.focus();
		}
	});

	// ----------------------------------------
	// Render
	return (
		<div class={"w-full"}>
			<div
				class={classnames("field-control relative flex flex-col", {
					"border-danger": props.errors?.message !== undefined,
				})}
			>
				<FormLabel
					id={props.id}
					label={props.copy?.label}
					description={props.copy?.describedBy}
					tooltip={props.copy?.tooltip}
					focused={inputFocus()}
					required={props.required}
					theme={"full"}
					altLocaleError={props.altLocaleError}
					localized={props.localized}
					fieldColumnIsMissing={props.fieldColumnIsMissing}
				/>
				<input
					ref={input}
					class={classnames(
						"min-w-0 rounded-b-md bg-transparent ps-2.5 pt-1 pb-2 text-sm text-subtitle placeholder:text-muted focus:outline-hidden disabled:cursor-not-allowed disabled:text-muted",
						{
							"pe-9": props.type === "password",
							"pe-2.5": props.type !== "password",
							"pt-2": props.copy?.label === undefined,
						},
					)}
					onKeyDown={(e) => {
						e.stopPropagation();
					}}
					id={props.id}
					name={props.name}
					type={inputType()}
					value={props.value}
					onInput={(e) => props.onChange(e.currentTarget.value)}
					placeholder={props.copy?.placeholder}
					{...fieldFeedback({
						id: props.id,
						description: props.copy?.describedBy,
						errors: props.errors,
					})}
					autocomplete={props.autoComplete}
					inputmode={props.inputMode}
					required={props.required}
					disabled={props.disabled}
					onFocus={() => setInputFocus(true)}
					onKeyUp={(e) => props.onKeyUp?.(e)}
					onBlur={() => {
						setInputFocus(false);
						props.onBlur?.();
					}}
				/>
				<Show when={props.type === "password"}>
					<PasswordVisibilityButton
						visible={passwordVisible()}
						disabled={props.disabled}
						onToggle={() => setPasswordVisible(!passwordVisible())}
					/>
				</Show>
			</div>
			<FieldFeedback
				id={props.id}
				describedBy={props.copy?.describedBy}
				errors={props.errors}
			/>
		</div>
	);
};
