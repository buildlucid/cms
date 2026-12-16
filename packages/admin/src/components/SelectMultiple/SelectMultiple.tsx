import type { JSX } from "@solidjs/web";
import type { ErrorResult, FieldError } from "@types";
import classnames from "classnames";
import { TbOutlineChevronDown } from "solid-icons/tb";
import {
	createEffect,
	createMemo,
	createSignal,
	For,
	omit,
	Show,
} from "solid-js";
import Field from "@/components/Field/Field";
import { fieldFeedback } from "@/components/Field/utils/field-feedback";
import Menu from "@/components/Menu/Menu";
import SelectMenu from "@/components/Select/parts/SelectMenu";
import type { SelectSearch } from "@/components/Select/Select";
import T from "@/translations";
import RemoveValueButton from "./parts/RemoveValueButton";

export type SelectMultipleOption = {
	value: string | number;
	label: string;
	/** Prevents adding or removing this option. */
	locked?: boolean;
};

export type SelectMultipleVariant = "default" | "list";

export interface SelectMultipleProps<
	Option extends SelectMultipleOption = SelectMultipleOption,
>
	extends JSX.AriaAttributes {
	id: string;
	name: string;
	values: Option[];
	onChange: (_values: Option[]) => void;
	options: Option[];
	label?: string;
	placeholder?: string;
	description?: string;
	errors?: ErrorResult | FieldError;
	required?: boolean;
	disabled?: boolean;
	/** Blocks changes while the selection saves, keeping keyboard focus on the field. */
	loading?: boolean;
	/** Adds a search input above the options, for options found as people type. */
	search?: SelectSearch;
	/** Shows choices as chips in the control or in a list above it. @default "default" */
	variant?: SelectMultipleVariant;
	labelStart?: JSX.Element;
	labelEnd?: JSX.Element;
	/** Applied to the field. Target `[data-select-multiple-trigger]` for the trigger. */
	class?: string;
	renderValue?: (_props: {
		value: Option;
		removeValue: () => void;
	}) => JSX.Element;
	renderOption?: (_props: { option: Option; selected: boolean }) => JSX.Element;
}

/**
 * A dropdown for choosing several options, with a label, description and
 * validation errors.
 *
 * @example
 * ```tsx
 * import { SelectMultiple } from "@lucidcms/admin/components";
 * import { useTranslation } from "@lucidcms/admin/hooks";
 *
 * const { t } = useTranslation();
 *
 * return (
 * 	<SelectMultiple
 * 		id="tags"
 * 		name="tags"
 * 		label={t("tags")}
 * 		values={tags()}
 * 		onChange={setTags}
 * 		options={tagOptions()}
 * 	/>
 * );
 * ```
 */
function SelectMultiple<
	Option extends SelectMultipleOption = SelectMultipleOption,
>(props: SelectMultipleProps<Option>) {
	// ----------------------------------------
	// State & Hooks
	const ariaProps = omit(
		props,
		"id",
		"name",
		"values",
		"onChange",
		"options",
		"label",
		"placeholder",
		"description",
		"errors",
		"required",
		"disabled",
		"loading",
		"search",
		"variant",
		"labelStart",
		"labelEnd",
		"class",
		"renderValue",
		"renderOption",
	);
	let trigger: HTMLButtonElement | undefined;
	const [open, setOpen] = createSignal(false);

	// ----------------------------------------
	// Memos
	const stacked = () => props.variant === "list";
	const disabled = () => props.disabled || props.loading;
	const placeholder = () => props.placeholder ?? T()("common.select");
	const accessibleName = createMemo(() => {
		const label = props["aria-label"] ?? props.label;
		return (stacked() || !props.values.length) &&
			label &&
			label !== placeholder()
			? `${label}, ${placeholder()}`
			: label || placeholder();
	});
	const selection = createMemo(() =>
		props.values.map((option) => option.label).join(", "),
	);

	// ----------------------------------------
	// Functions
	const setValues = (values: Option[]) => {
		if (disabled()) {
			return;
		}

		props.onChange(values);
	};
	const isLocked = (value: Option) =>
		value.locked === true ||
		props.options.some(
			(option) => option.value === value.value && option.locked === true,
		);
	const removeValue = (value: Option) => {
		if (isLocked(value)) return;
		setValues(props.values.filter((v) => v.value !== value.value));
	};
	const removeSelection = (value: Option) => {
		trigger?.focus({ preventScroll: true });
		removeValue(value);
	};
	const toggleValue = (value: Option) => {
		const exists = props.values.find((v) => v.value === value.value);
		if (!exists) {
			setValues([...props.values, value]);
		} else {
			removeValue(value);
		}
	};

	// ----------------------------------------
	// Effects
	createEffect(disabled, (unavailable) => {
		if (!unavailable || !open()) return;
		trigger?.focus({ preventScroll: true });
		setOpen(false);
	});

	// ----------------------------------------
	// Render
	const renderValue = (value: Option) => (
		<li
			data-select-multiple-value
			inert={props.disabled || isLocked(value)}
			class={classnames(
				"flex min-w-0 max-w-full items-center gap-2 text-sm text-subtitle",
				stacked()
					? "min-h-9 px-2.5 py-1.5 has-[button]:pe-1.5"
					: "min-h-6.5 rounded border border-border bg-card px-1.5 has-[button]:pe-0",
				{ "opacity-60": props.disabled },
			)}
		>
			<Show
				when={props.renderValue}
				fallback={
					<>
						<span class="min-w-0 truncate">{value.label}</span>
						<Show when={!props.disabled && !isLocked(value)}>
							<RemoveValueButton
								label={value.label}
								onRemove={() => removeSelection(value)}
							/>
						</Show>
					</>
				}
			>
				{(render) =>
					render()({ value, removeValue: () => removeSelection(value) })
				}
			</Show>
		</li>
	);
	return (
		<Field.Root
			id={props.id}
			required={props.required}
			disabled={props.disabled}
			errors={props.errors}
			class={props.class}
		>
			<Field.Label start={props.labelStart} end={props.labelEnd}>
				{props.label}
			</Field.Label>
			<Show when={stacked() && props.values.length > 0}>
				<ul class="mb-2 divide-y divide-border rounded-md border border-border bg-card">
					<For each={props.values}>{renderValue}</For>
				</ul>
			</Show>
			<Menu.Root
				open={open()}
				onOpenChange={(open) => setOpen(!disabled() && open)}
				gutter={5}
			>
				<div class="grid min-w-0">
					<Menu.Trigger
						aria-haspopup={props.search ? "dialog" : "menu"}
						ref={trigger}
						{...ariaProps}
						data-select-multiple-trigger
						id={props.id}
						aria-label={accessibleName()}
						aria-busy={props.loading ? "true" : undefined}
						aria-disabled={props.loading ? "true" : undefined}
						{...fieldFeedback(props, { selection: selection() })}
						class="field-control col-start-1 row-start-1 flex min-h-9 items-center gap-2 px-2.5 pointer-coarse:min-h-10 aria-busy:cursor-progress"
						disabled={props.disabled}
					>
						<Show when={stacked() || props.values.length === 0}>
							<span class="truncate text-muted">{placeholder()}</span>
						</Show>
						<TbOutlineChevronDown
							size={14}
							class="ms-auto shrink-0 text-icon"
							aria-hidden="true"
						/>
					</Menu.Trigger>
					<Show when={selection()}>
						<span class="sr-only" id={`${props.id}-selection`}>
							{T()("common.selected.values", { values: selection() })}
						</span>
					</Show>
					<Show when={!stacked() && props.values.length > 0}>
						<ul class="pointer-events-none relative col-start-1 row-start-1 flex min-w-0 flex-wrap items-center gap-1 py-1 ps-1 pe-9 text-start [&_:is(button,a,input,[role=button])]:pointer-events-auto">
							<For each={props.values}>{renderValue}</For>
						</ul>
					</Show>
				</div>
				<SelectMenu
					id={props.id}
					search={props.search}
					empty={props.options.length === 0}
				>
					<For each={props.options}>
						{(option) => {
							const selected = () =>
								props.values.find((v) => v.value === option.value);

							return (
								<Menu.CheckboxItem
									indicatorPosition={stacked() ? "end" : undefined}
									textValue={option.label}
									disabled={disabled() || option.locked || selected()?.locked}
									checked={!!selected()}
									onChange={() => toggleValue(option)}
								>
									{props.renderOption
										? props.renderOption({
												option,
												selected: !!selected(),
											})
										: option.label}
								</Menu.CheckboxItem>
							);
						}}
					</For>
				</SelectMenu>
			</Menu.Root>
			<Field.Error />
			<Show when={props.description}>
				{(description) => (
					<Field.Description>{description()}</Field.Description>
				)}
			</Show>
		</Field.Root>
	);
}

export default SelectMultiple;
