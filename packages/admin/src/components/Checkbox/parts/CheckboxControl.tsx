import { Checkbox as KobalteCheckbox } from "@kobalte/core/checkbox";
import classnames from "classnames";
import { TbOutlineCheck, TbOutlineMinus } from "solid-icons/tb";
import { type Component, children, createSignal, omit, Show } from "solid-js";
import { fieldFeedback } from "@/components/Field/utils/field-feedback";
import HelpTip from "@/components/HelpTip/HelpTip";
import type { CheckboxProps } from "../Checkbox";

/** The checkbox and its inline label, for use within a field. */
const CheckboxControl: Component<
	CheckboxProps & {
		/** A value beside the check when Field.Label already names the control. */
		stateLabel?: string;
	}
> = (props) => {
	// ----------------------------------------
	// State & Hooks
	const inputProps = omit(
		props,
		"id",
		"name",
		"value",
		"onChange",
		"indeterminate",
		"label",
		"stateLabel",
		"variant",
		"labelStart",
		"description",
		"tooltip",
		"errors",
		"required",
		"disabled",
		"class",
		//* passed on below, as the input only takes strings for these
		"aria-label",
		"aria-labelledby",
		"aria-describedby",
	);
	const [focused, setFocused] = createSignal(false);
	const labelStart = children(() => props.labelStart);

	// ----------------------------------------
	// Derived State
	const boxed = () =>
		props.variant !== undefined && props.variant !== "default";
	const colored = () => boxed() && props.variant !== "button";
	const filled = () => colored() && props.value;

	// ----------------------------------------
	// Render
	return (
		<div class="flex items-center justify-between gap-2">
			<KobalteCheckbox
				data-checkbox
				class={classnames("group flex min-w-0 items-center gap-2.5", {
					"relative min-h-9 pointer-coarse:min-h-10 max-w-full cursor-pointer rounded-md border px-3 py-1.5 text-sm transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus":
						boxed(),
					"bg-input text-subtitle": boxed() && !filled() && !props.disabled,
					"bg-soft text-muted": boxed() && !filled() && props.disabled,
					"border-border": boxed() && !filled() && props.errors === undefined,
					"border-danger-low-border bg-danger-low":
						boxed() && !filled() && props.errors !== undefined,
					"hover:border-body/25 hover:bg-card-hover":
						boxed() && !filled() && !props.disabled && !props.errors,
					"border-primary bg-primary text-primary-foreground hover:bg-primary-hover":
						filled() && props.variant === "button-primary",
					"border-secondary bg-secondary text-secondary-foreground hover:bg-secondary-hover":
						filled() && props.variant === "button-secondary",
					"border-danger bg-danger text-danger-foreground hover:bg-danger-hover":
						filled() && props.variant === "button-danger",
					"cursor-not-allowed": props.disabled,
				})}
				required={props.required}
				disabled={props.disabled}
				name={props.name}
				checked={props.value}
				indeterminate={props.indeterminate}
				onChange={props.onChange}
			>
				<KobalteCheckbox.Input
					id={props.id}
					{...inputProps}
					aria-label={
						props.label ? undefined : props["aria-label"] || undefined
					}
					aria-labelledby={props["aria-labelledby"] || undefined}
					{...fieldFeedback(props, {
						selection: props.stateLabel,
					})}
					onFocus={() => setFocused(true)}
					onBlur={() => setFocused(false)}
				/>
				<KobalteCheckbox.Control
					data-checkbox-control
					onClick={(event) => event.stopPropagation()}
					class={classnames(
						"inline-flex size-4 min-w-4 items-center justify-center rounded-sm border transition-colors",
						{
							//* stretches the hit area over the whole box, so any part of it toggles
							"after:absolute after:inset-0 after:content-['']": boxed(),
							"relative after:absolute after:-inset-1.5": !boxed(),
							"cursor-pointer hover:border-body": !props.disabled,
							"cursor-not-allowed opacity-60": props.disabled,
							"border-control bg-input text-primary-foreground data-checked:border-primary data-checked:bg-primary data-indeterminate:border-primary data-indeterminate:bg-primary":
								!filled(),
							"border-focus outline-2 outline-offset-2 outline-focus":
								!boxed() && focused(),
							"border-card bg-card text-body": filled(),
						},
					)}
				>
					<KobalteCheckbox.Indicator class="relative h-full w-full animate-check-in">
						<div class="absolute inset-0 flex justify-center items-center">
							<Show
								when={props.indeterminate}
								fallback={<TbOutlineCheck size={12} />}
							>
								<TbOutlineMinus size={12} />
							</Show>
						</div>
					</KobalteCheckbox.Indicator>
				</KobalteCheckbox.Control>
				<Show when={props.stateLabel}>
					{(state) => (
						<span id={`${props.id}-selection`} class="min-w-0 wrap-anywhere">
							{state()}
						</span>
					)}
				</Show>
				<Show when={labelStart() || props.label}>
					<KobalteCheckbox.Label
						data-checkbox-label
						class={classnames(
							"flex min-w-0 items-center gap-1 text-sm transition-colors",
							{
								truncate: boxed(),
								"text-body": !boxed() && !props.disabled,
								"text-muted": !boxed() && props.disabled,
								"text-primary-hover": !boxed() && focused(),
							},
						)}
					>
						{labelStart()}
						<Show when={props.label}>
							<Show when={props["aria-label"]}>
								<span class="sr-only">{props["aria-label"]}</span>
							</Show>
							<span
								aria-hidden={props["aria-label"] ? "true" : undefined}
								class={classnames("min-w-0", {
									truncate: boxed(),
									"wrap-anywhere": !boxed(),
								})}
							>
								{props.label}
							</span>
						</Show>
					</KobalteCheckbox.Label>
				</Show>
				<Show when={props.tooltip}>
					<KobalteCheckbox.Description class="sr-only">
						{props.tooltip}
					</KobalteCheckbox.Description>
				</Show>
			</KobalteCheckbox>
			<Show when={props.tooltip}>
				{(tooltip) => (
					<HelpTip
						label={props.label || props["aria-label"] || undefined}
						copy={tooltip()}
					/>
				)}
			</Show>
		</div>
	);
};

export default CheckboxControl;
