import type { JSX } from "@solidjs/web";
import type { ErrorResult, FieldError } from "@types";
import { type Component, createMemo, createSignal, Show } from "solid-js";
import Field from "@/components/Field/Field";
import { fieldFeedback } from "@/components/Field/utils/field-feedback";
import T from "@/translations";
import SliderTrack from "./SliderTrack";

export interface SliderProps {
	id: string;
	name: string;
	/** One value per thumb, lowest first. */
	value: number[];
	onChange: (_value: number[]) => void;
	min: number;
	max: number;
	step: number;
	/** Use 2 to select a range. @default 1 */
	thumbs?: 1 | 2;
	label?: string;
	description?: string;
	/** Help text shown in a tooltip beside the slider. */
	tooltip?: string;
	errors?: ErrorResult | FieldError;
	required?: boolean;
	disabled?: boolean;
	labelStart?: JSX.Element;
	labelEnd?: JSX.Element;
	/** Applied to the field. Target `[data-slider-control]` for the track. */
	class?: string;
}

const clamp = (value: number, min: number, max: number) =>
	Math.min(Math.max(value, min), max);

/**
 * A slider for choosing a number, or a range with two thumbs. Each thumb also
 * has a number input.
 *
 * @example
 * ```tsx
 * import { Slider } from "@lucidcms/admin/components";
 * import { useTranslation } from "@lucidcms/admin/hooks";
 *
 * const { t } = useTranslation();
 *
 * return (
 * 	<Slider
 * 		id="quality"
 * 		name="quality"
 * 		label={t("media.processed.quality")}
 * 		value={[quality()]}
 * 		onChange={([value]) => setQuality(value)}
 * 		min={0}
 * 		max={100}
 * 		step={5}
 * 	/>
 * );
 * ```
 */
const Slider: Component<SliderProps> = (props) => {
	// ----------------------------------------
	// State & Hooks
	//* what's typed into a number field until it commits, so other attribute updates don't put the old value back
	const [draft, setDraft] = createSignal<{ index: number; text: string }>();

	// ----------------------------------------
	// Memos
	const expectedLength = createMemo(() => (props.thumbs === 2 ? 2 : 1));
	const value = createMemo(() => {
		const normalized = props.value
			.filter((item) => typeof item === "number" && Number.isFinite(item))
			.slice(0, expectedLength())
			.map((item) => clamp(item, props.min, props.max))
			.toSorted((a, b) => a - b);

		if (normalized.length === expectedLength()) return normalized;
		return props.thumbs === 2 ? [props.min, props.max] : [props.min];
	});
	const valueCharacters = createMemo(() => {
		const stepDecimals = String(props.step).split(".")[1]?.length ?? 0;
		const bounds = [props.min, props.max].map(
			(bound) =>
				Math.trunc(bound).toString().length +
				(stepDecimals > 0 ? stepDecimals + 1 : 0),
		);
		return Math.max(...bounds, 2);
	});

	// ----------------------------------------
	// Functions
	const valueLabel = (index: number) => {
		if (props.thumbs !== 2) return props.label || T()("fields.range.value");
		const thumb =
			index === 0
				? T()("fields.range.start.value")
				: T()("fields.range.end.value");
		return props.label ? `${props.label}, ${thumb}` : thumb;
	};
	const numericInputId = (index: number) =>
		index === 0 ? props.id : `${props.id}-value-${index}`;
	const updateValue = (index: number, nextValue: number) => {
		if (!Number.isFinite(nextValue)) return;

		const next = [...value()];
		next[index] = clamp(nextValue, props.min, props.max);
		props.onChange(next.toSorted((a, b) => a - b));
	};
	const renderNumericInput = (index: number) => (
		<input
			id={numericInputId(index)}
			type="number"
			value={draft()?.index === index ? draft()?.text : value()[index]}
			min={props.min}
			max={props.max}
			step={props.step}
			disabled={props.disabled}
			aria-label={valueLabel(index)}
			{...fieldFeedback(props)}
			class="no-number-spinner h-9 min-w-12 max-w-1/3 appearance-none rounded-md border field-border bg-input px-1 text-center text-sm tabular-nums text-title focus-field disabled:cursor-not-allowed disabled:opacity-50"
			style={{ width: `calc(${valueCharacters()}ch + 1rem)` }}
			onInput={(event) => {
				setDraft({ index, text: event.currentTarget.value });
			}}
			onChange={(event) => {
				//* an empty or invalid entry is NaN, which keeps the saved value
				updateValue(index, event.currentTarget.valueAsNumber);
				setDraft(undefined);
			}}
			onBlur={() => {
				setDraft(undefined);
			}}
		/>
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
			<Field.Label
				tooltip={props.tooltip}
				start={props.labelStart}
				end={props.labelEnd}
			>
				{props.label}
			</Field.Label>
			<div class="flex w-full items-center gap-1.5 sm:gap-2">
				{renderNumericInput(0)}
				<SliderTrack
					name={props.name}
					value={value()}
					onChange={props.onChange}
					min={props.min}
					max={props.max}
					step={props.step}
					disabled={props.disabled}
					label={valueLabel(0)}
					endLabel={valueLabel(1)}
					feedback={fieldFeedback(props)}
				/>
				<Show when={props.thumbs === 2}>{renderNumericInput(1)}</Show>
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

export default Slider;
