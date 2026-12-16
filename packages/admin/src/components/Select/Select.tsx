import type { JSX } from "@solidjs/web";
import type { ErrorResult, FieldError } from "@types";
import classNames from "classnames";
import {
	TbOutlineChevronDown,
	TbOutlineKeyboard,
	TbOutlineX,
} from "solid-icons/tb";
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
import Kbd from "@/components/Kbd/Kbd";
import Menu from "@/components/Menu/Menu";
import SelectMenu from "@/components/Select/parts/SelectMenu";
import T from "@/translations";

export type ValueT = string | number | undefined;
export type SelectOption = {
	value: ValueT;
	label: string;
	/** Shown under the label in the dropdown, not on the trigger. */
	description?: string;
};

export type SelectValue<Option extends SelectOption = SelectOption> =
	| Option["value"]
	| undefined;

export interface SelectSearch {
	value: string;
	onChange: (_value: string) => void;
	loading?: boolean;
	placeholder?: string;
}

export type SelectSize = "sm" | "md";

export interface SelectProps<Option extends SelectOption = SelectOption>
	extends JSX.AriaAttributes {
	id: string;
	name: string;
	value: SelectValue<Option>;
	onChange: (_value: SelectValue<Option>) => void;
	options: Option[];
	label?: string;
	description?: string;
	errors?: ErrorResult | FieldError;
	required?: boolean;
	disabled?: boolean;
	/** Adds a search input above the options. */
	search?: SelectSearch;
	/** Adds an option that clears the selection. */
	clearable?: boolean;
	/** Shows the invalid style without an error message. */
	invalid?: boolean;
	/** @default "md" */
	size?: SelectSize;
	/** Keyboard shortcut shown on the trigger. */
	shortcut?: string;
	shortcutDisplay?: "full" | "compact";
	/** Pass `false` to show nothing when no option is selected. */
	placeholder?: string | false;
	labelStart?: JSX.Element;
	labelEnd?: JSX.Element;
	/** Applied to the field. Target `[data-select-trigger]` for the trigger. */
	class?: string;
	renderValue?: (_props: { option: Option }) => JSX.Element;
	renderOption?: (_props: { option: Option; selected: boolean }) => JSX.Element;
	/** Called with the option the pointer or keyboard highlights, and with `undefined` when the menu closes. */
	onHighlight?: (_option: Option | undefined) => void;
}

/**
 * A dropdown for choosing one option, with a label, description and validation
 * errors.
 *
 * @example
 * ```tsx
 * import { Select } from "@lucidcms/admin/components";
 * import { useTranslation } from "@lucidcms/admin/hooks";
 *
 * const { t } = useTranslation();
 *
 * return (
 * 	<Select
 * 		id="status"
 * 		name="status"
 * 		label={t("common.status")}
 * 		value={status()}
 * 		onChange={setStatus}
 * 		options={[
 * 			{ value: "active", label: t("common.status.active") },
 * 			{ value: "inactive", label: t("common.status.inactive") },
 * 		]}
 * 	/>
 * );
 * ```
 */
function Select<Option extends SelectOption = SelectOption>(
	props: SelectProps<Option>,
) {
	// ----------------------------------------
	// State & Hooks
	//* the rest is aria-*, which goes on the trigger
	const ariaProps = omit(
		props,
		"id",
		"name",
		"value",
		"onChange",
		"options",
		"label",
		"description",
		"errors",
		"required",
		"disabled",
		"search",
		"clearable",
		"invalid",
		"size",
		"shortcut",
		"shortcutDisplay",
		"placeholder",
		"labelStart",
		"labelEnd",
		"class",
		"renderValue",
		"renderOption",
		"onHighlight",
	);
	const [open, setOpen] = createSignal(false);

	// ----------------------------------------
	// Memos
	const placeholderText = createMemo(() =>
		props.placeholder === false
			? ""
			: (props.placeholder ?? T()("common.nothing.selected")),
	);
	const selectedOption = createMemo(() => {
		if (props.value === undefined || props.value === "") return undefined;
		return props.options.find((option) => option.value === props.value);
	});
	//* A menu button needs its visible text in the name for voice control.
	const accessibleName = createMemo(() => {
		const label = props["aria-label"] ?? props.label;
		const value = selectedOption()?.label ?? placeholderText();
		return label && value && label !== value
			? `${label}, ${value}`
			: label || value || T()("common.select");
	});
	const canClear = () =>
		props.clearable === true && props.value !== undefined && props.value !== "";

	// ----------------------------------------
	// Functions
	const renderSelectedValue = () => {
		const option = selectedOption();
		if (option && props.renderValue) {
			return props.renderValue({
				option,
			});
		}
		if (option) {
			return <span class="truncate">{option.label}</span>;
		}
		if (props.placeholder === false) {
			return <span class="truncate">&nbsp;</span>;
		}

		return <span class="truncate text-muted">{placeholderText()}</span>;
	};

	// ----------------------------------------
	// Effects
	createEffect(
		() => props.disabled,
		(disabled) => {
			if (disabled) {
				setOpen(false);
			}
		},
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
			<Menu.Root
				open={open()}
				onOpenChange={(open) => {
					setOpen(!props.disabled && open);
					if (!open) props.onHighlight?.(undefined);
				}}
				gutter={5}
			>
				<Field.Label start={props.labelStart} end={props.labelEnd}>
					{props.label}
				</Field.Label>
				<div class="relative">
					<Menu.Trigger
						aria-haspopup={props.search ? "dialog" : "menu"}
						data-select-trigger
						id={props.id}
						{...ariaProps}
						{...fieldFeedback(props)}
						aria-label={accessibleName()}
						class={classNames(
							"field-control flex items-center justify-between overflow-hidden px-2.5",
							{
								"h-9": props.size !== "sm",
								"h-8": props.size === "sm",
							},
						)}
						disabled={props.disabled}
					>
						<div class="flex min-w-0 flex-1 items-center text-start">
							<Show
								when={
									props.shortcut &&
									(props.shortcutDisplay === undefined ||
										props.shortcutDisplay === "full")
								}
							>
								<Kbd class="me-1.5">{props.shortcut}</Kbd>
							</Show>
							{renderSelectedValue()}
						</div>
						<div class="ms-2 flex shrink-0 items-center gap-1">
							<Show
								when={props.shortcut && props.shortcutDisplay === "compact"}
							>
								<span
									class="bg-background hidden px-1.5 py-1 rounded-md border border-border text-body md:inline-flex items-center justify-center"
									title={props.shortcut}
								>
									<TbOutlineKeyboard size={12} aria-hidden="true" />
								</span>
							</Show>
							<TbOutlineChevronDown
								size={14}
								aria-hidden="true"
								class={classNames("text-icon", { "ms-6": canClear() })}
							/>
						</div>
					</Menu.Trigger>
					<Show when={canClear()}>
						<button
							type="button"
							class="focus-ring absolute end-7 top-1/2 flex size-6 -translate-y-1/2 items-center justify-center rounded text-icon transition-colors enabled:hover:bg-card-hover enabled:hover:text-icon-hover"
							disabled={props.disabled}
							aria-label={T()("common.clear")}
							onClick={() => props.onChange(undefined)}
						>
							<TbOutlineX size={14} />
						</button>
					</Show>
				</div>
				<SelectMenu
					id={props.id}
					search={props.search}
					empty={props.options.length === 0}
				>
					<For each={props.options}>
						{(option) => (
							<Menu.Item
								textValue={option.label}
								disabled={props.disabled}
								selected={props.value === option.value}
								onHighlight={() => props.onHighlight?.(option)}
								onSelect={() => {
									if (props.disabled) {
										return;
									}

									props.onChange(option.value);
									setOpen(false);
								}}
							>
								{props.renderOption ? (
									props.renderOption({
										option,
										selected: props.value === option.value,
									})
								) : (
									<Show when={option.description} fallback={option.label}>
										{(description) => (
											<span class="flex flex-col">
												<span>{option.label}</span>
												<span class="whitespace-normal text-xs text-muted">
													{description()}
												</span>
											</span>
										)}
									</Show>
								)}
							</Menu.Item>
						)}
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

export default Select;
