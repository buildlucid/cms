import type { JSX } from "@solidjs/web";
import type { ErrorResult, FieldError } from "@types";
import { type Component, For, omit, Show } from "solid-js";
import Field from "@/components/Field/Field";
import { fieldFeedback } from "@/components/Field/utils/field-feedback";
import Tooltip from "@/components/Tooltip/Tooltip";
import T from "@/translations";

export interface ColorPickerProps
	extends
		JSX.AriaAttributes,
		Pick<
			JSX.InputHTMLAttributes<HTMLInputElement>,
			"onFocus" | "onBlur" | "onKeyUp"
		> {
	id: string;
	name: string;
	/** Any CSS color. The picker sets hex values. */
	value: string;
	onChange: (_value: string) => void;
	label?: string;
	description?: string;
	/** Help text shown in a tooltip beside the input. */
	tooltip?: string;
	placeholder?: string;
	/** Colors shown as swatches under the input. */
	presets?: string[];
	errors?: ErrorResult | FieldError;
	required?: boolean;
	disabled?: boolean;
	labelStart?: JSX.Element;
	labelEnd?: JSX.Element;
	/** Applied to the field. Target `[data-color-picker-control]` for the input. */
	class?: string;
}

/**
 * A color input with a picker, and optional preset swatches.
 *
 * @example
 * ```tsx
 * import { ColorPicker } from "@lucidcms/admin/components";
 * import { useTranslation } from "@lucidcms/admin/hooks";
 *
 * const { t } = useTranslation();
 *
 * return (
 * 	<ColorPicker
 * 		id="accent"
 * 		name="accent"
 * 		label={t("accent.color")}
 * 		value={accent()}
 * 		onChange={setAccent}
 * 		presets={["#0f172a", "#2563eb", "#16a34a"]}
 * 	/>
 * );
 * ```
 */
const ColorPicker: Component<ColorPickerProps> = (props) => {
	// ----------------------------------------
	// State & Hooks
	const inputProps = omit(
		props,
		"id",
		"name",
		"value",
		"onChange",
		"label",
		"description",
		"tooltip",
		"placeholder",
		"presets",
		"errors",
		"required",
		"disabled",
		"labelStart",
		"labelEnd",
		"class",
	);
	let pickerRef: HTMLInputElement | undefined;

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
				<Tooltip
					type="button"
					class="absolute start-2 top-1/2 size-6 -translate-y-1/2 cursor-pointer rounded-sm border border-control focus-ring forced-colors:forced-color-adjust-none forced-colors:border-[ButtonText] disabled:cursor-not-allowed disabled:opacity-50"
					style={{ "background-color": props.value || undefined }}
					disabled={props.disabled}
					content={T()("fields.color.picker.open")}
					aria-label={T()("fields.color.picker.open")}
					onClick={() => pickerRef?.click()}
				/>
				{/* the native picker is what the swatch opens, so it stays out of the tab order */}
				<input
					ref={pickerRef}
					type="color"
					class="sr-only"
					value={props.value}
					onInput={(event) => props.onChange(event.currentTarget.value)}
					disabled={props.disabled}
					tabindex={-1}
					aria-hidden="true"
				/>
				<input
					{...inputProps}
					data-color-picker-control
					id={props.id}
					name={props.name}
					type="text"
					value={props.value}
					placeholder={props.placeholder}
					required={props.required}
					disabled={props.disabled}
					class="field-control h-9 ps-10 pe-2.5"
					{...fieldFeedback(props)}
					onInput={(event) => props.onChange(event.currentTarget.value)}
				/>
			</div>
			<Show when={(props.presets?.length ?? 0) > 0}>
				<div class="mt-1 -mx-1 overflow-x-auto p-1 hide-scrollbar">
					<ul class="flex flex-nowrap items-center gap-1">
						<For each={props.presets}>
							{(preset) => (
								<li class="shrink-0">
									<Tooltip
										type="button"
										class="block size-7 rounded-md border border-control focus-ring forced-colors:forced-color-adjust-none forced-colors:border-[ButtonText] disabled:cursor-not-allowed disabled:opacity-50"
										style={{ "background-color": preset }}
										disabled={props.disabled}
										content={preset}
										aria-label={T()("fields.color.preset", { value: preset })}
										onClick={() => props.onChange(preset)}
									/>
								</li>
							)}
						</For>
					</ul>
				</div>
			</Show>
			<Field.Error />
			<Show when={props.description}>
				{(description) => (
					<Field.Description>{description()}</Field.Description>
				)}
			</Show>
		</Field.Root>
	);
};

export default ColorPicker;
