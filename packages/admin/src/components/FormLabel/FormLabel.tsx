import { dynamic, type JSX } from "@solidjs/web";
import classnames from "classnames";
import { type Component, children, Show } from "solid-js";
import { FieldLabelMarkers } from "@/components/FieldLabelMarkers/FieldLabelMarkers";
import HelpTip from "@/components/HelpTip/HelpTip";
import T from "@/translations";

interface LabelProps {
	id: string;
	label?: JSX.Element;
	/** Names a group of controls via aria-labelledby. */
	group?: boolean;
	focused?: boolean;
	required?: boolean;
	theme: "full" | "basic";
	class?: string;

	localized?: boolean;
	altLocaleError?: boolean;
	fieldColumnIsMissing?: boolean;
	/** Renders lock and locale markers unless disabled because `startSlot` already supplies them. */
	markers?: boolean;
	/** Shown as an info tooltip at the end of the label. Give the control `aria-describedby` for screen readers. */
	description?: string;
	tooltip?: string;
	/** Before the label text, after any field markers. */
	startSlot?: JSX.Element;
	rightSlot?: JSX.Element;
}

export const FormLabel: Component<LabelProps> = (props) => {
	// ----------------------------------
	// State & Hooks
	const label = children(() => props.label);
	const rightSlot = children(() => props.rightSlot);
	const helpLabel = () => {
		const value = label();
		return typeof value === "string" ? value : undefined;
	};
	const Label = dynamic(() => (props.group ? "span" : "label"));

	// ----------------------------------
	// Render
	return (
		<Show
			when={
				label() !== undefined ||
				rightSlot() !== undefined ||
				props.tooltip ||
				props.description
			}
		>
			<div
				data-field-label
				class={classnames(
					"flex min-w-0 items-center justify-between gap-3 text-sm font-medium text-subtitle",
					props.theme === "full" ? "pt-2 px-2.5" : "mb-1.5",
					props.class,
				)}
			>
				<div class="flex min-w-0 items-center gap-1">
					<Show when={label() !== undefined}>
						<Show when={props.markers !== false}>
							<FieldLabelMarkers
								localized={props.localized}
								altLocaleError={props.altLocaleError}
								fieldColumnIsMissing={props.fieldColumnIsMissing}
							/>
						</Show>
						{props.startSlot}
						<Label
							id={props.group ? `${props.id}-label` : undefined}
							for={props.group ? undefined : props.id}
							class={classnames("min-w-0 transition-colors wrap-anywhere", {
								"text-primary-hover": props.focused,
							})}
						>
							{label()}
							<Show when={props.required}>
								<span aria-hidden="true" class="ms-1 text-xs text-danger">
									*
								</span>
							</Show>
							<Show when={props.group && props.required}>
								<span class="sr-only"> {T()("fields.required")}</span>
							</Show>
						</Label>
					</Show>
				</div>
				<Show when={rightSlot() || props.description || props.tooltip}>
					<div class="flex shrink-0 items-center gap-1.5">
						{rightSlot()}
						<HelpTip
							label={helpLabel()}
							copy={[props.description, props.tooltip]
								.filter(Boolean)
								.join("\n\n")}
						/>
					</div>
				</Show>
			</div>
		</Show>
	);
};
