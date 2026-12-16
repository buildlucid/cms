import type { JSX } from "@solidjs/web";
import { type Component, createMemo, For, Show } from "solid-js";

const MAX_STEP_MARKERS = 40;

/** Native sliders share a rail. Each input covers only the values its thumb can reach. */
const SliderTrack: Component<{
	id?: string;
	name?: string;
	value: number[];
	onChange: (value: number[]) => void;
	min: number;
	max: number;
	step: number;
	disabled?: boolean;
	label: string;
	endLabel?: string;
	valueText?: string;
	feedback?: Pick<JSX.AriaAttributes, "aria-describedby" | "aria-invalid">;
}> = (props) => {
	// ----------------------------------------
	// Memos
	const first = () => props.value[0] ?? props.min;
	const last = () => props.value[1] ?? props.max;
	const range = () => props.value.length === 2;
	const fraction = (value: number) =>
		props.max > props.min ? (value - props.min) / (props.max - props.min) : 0;
	const start = () => (range() ? fraction(first()) : 0);
	const end = () => fraction(range() ? last() : first());
	const stepPositions = createMemo(() => {
		const distance = props.max - props.min;
		if (distance <= 0 || props.step <= 0) return [];

		const stepCount = Math.floor(distance / props.step + 1e-9);
		if (stepCount <= 1) return [];

		const interval = Math.max(1, Math.ceil(stepCount / MAX_STEP_MARKERS));
		const positions: number[] = [];
		for (let index = interval; index < stepCount; index += interval) {
			positions.push(((index * props.step) / distance) * 100);
		}
		return positions;
	});

	// ----------------------------------------
	// Render
	return (
		<div
			data-slider-control
			class="slider-track relative h-9 min-w-0 flex-1 has-disabled:opacity-60"
			style={{ "--slider-start": start(), "--slider-end": end() }}
		>
			<div
				aria-hidden="true"
				class="absolute inset-x-3 top-1/2 h-2 -translate-y-1/2"
			>
				<div class="absolute inset-y-0 -inset-x-3 mx-px rounded-full bg-soft ring-1 ring-control forced-colors:outline" />
				<div
					class={[
						"absolute inset-y-0 rounded-full bg-primary forced-colors:bg-[Highlight]",
						{ "-start-3 ms-px": !range() },
					]}
					style={{
						"inset-inline-start": range() ? `${start() * 100}%` : undefined,
						"inset-inline-end": `${(1 - end()) * 100}%`,
					}}
				/>
				<For each={stepPositions()}>
					{(position) => (
						<span
							class="absolute top-1/2 size-0.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-title/40 rtl:translate-x-1/2"
							style={{ "inset-inline-start": `${position}%` }}
						/>
					)}
				</For>
			</div>
			<input
				id={props.id}
				name={props.name}
				type="range"
				min={props.min}
				max={last()}
				step={props.step}
				value={first()}
				class="start-0"
				disabled={props.disabled}
				aria-label={props.label}
				aria-valuetext={props.valueText}
				{...props.feedback}
				onInput={(event) =>
					props.onChange(
						range()
							? [event.currentTarget.valueAsNumber, last()]
							: [event.currentTarget.valueAsNumber],
					)
				}
			/>
			<Show when={range()}>
				<div class="slider-end absolute inset-0">
					<input
						name={props.name}
						type="range"
						min={first()}
						max={props.max}
						step={props.step}
						value={last()}
						class="end-0"
						disabled={props.disabled}
						aria-label={props.endLabel}
						{...props.feedback}
						onInput={(event) =>
							props.onChange([first(), event.currentTarget.valueAsNumber])
						}
					/>
				</div>
			</Show>
		</div>
	);
};

export default SliderTrack;
