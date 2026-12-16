import { Dynamic, type JSX } from "@solidjs/web";
import type { ErrorResult, FieldError } from "@types";
import type { IconTypes } from "solid-icons";
import { children, Match, type ParentComponent, Show, Switch } from "solid-js";
import Button from "@/components/Button/Button";
import { fieldFeedback } from "@/components/Field/utils/field-feedback";
import { FieldFeedback } from "@/components/FieldFeedback/FieldFeedback";
import { FormLabel } from "@/components/FormLabel/FormLabel";
import { useFieldAccess } from "@/hooks/useFieldAccess/useFieldAccess";
import T from "@/translations";

export interface PickerFieldProps {
	id: string;
	copy?: {
		label?: string;
		describedBy?: string;
	};
	disabled?: boolean;
	required?: boolean;
	errors?: ErrorResult | FieldError | FieldError[];
	localized?: boolean;
	altLocaleError?: boolean;
	fieldColumnIsMissing?: boolean;
	/** Existing selections can still be removed when the user cannot browse. */
	canBrowse?: boolean;
}

interface PickerFieldContentProps extends PickerFieldProps {
	icon: IconTypes;
	selectLabel: string;
	onSelect: () => void;
	additionalAction?: JSX.Element;
	rightSlot?: JSX.Element;
	empty: boolean;
	multiple?: boolean;
}

/** A group of cards and actions with a shared field label, description and validation. */
const PickerField: ParentComponent<PickerFieldContentProps> = (props) => {
	// ----------------------------------------
	// State & Hooks
	const additionalAction = children(() => props.additionalAction);
	const access = useFieldAccess();

	// ----------------------------------------
	// Memos
	//* A locked field only shows its value. Keep actions in place while a save temporarily disables the form.
	const showActions = () =>
		access() !== "locked" &&
		(props.multiple || props.empty) &&
		(props.canBrowse !== false || !!additionalAction());

	// ----------------------------------------
	// Render
	return (
		<div class="@container w-full min-w-0">
			<FormLabel
				group
				rightSlot={props.rightSlot}
				id={props.id}
				label={props.copy?.label}
				description={props.copy?.describedBy}
				required={props.required}
				theme="basic"
				altLocaleError={props.altLocaleError}
				localized={props.localized}
				fieldColumnIsMissing={props.fieldColumnIsMissing}
			/>
			<div
				role="group"
				data-picker-field
				id={props.id}
				aria-labelledby={
					props.copy?.label !== undefined ? `${props.id}-label` : undefined
				}
				{...fieldFeedback({
					id: props.id,
					errors: props.errors,
					description: props.copy?.describedBy,
				})}
				class="flex min-w-0 flex-col gap-2"
			>
				{props.children}
				<Switch>
					<Match when={showActions()}>
						<div class="flex flex-wrap items-center gap-2">
							<Show when={props.canBrowse !== false}>
								<Button
									variant="outline"
									size="sm"
									data-field-action=""
									aria-haspopup="dialog"
									onClick={props.onSelect}
									disabled={props.disabled}
								>
									<Dynamic
										component={props.icon}
										size={15}
										aria-hidden="true"
									/>
									{props.selectLabel}
								</Button>
							</Show>
							{additionalAction()}
						</div>
					</Match>
					<Match when={props.empty}>
						<p class="text-sm text-muted">
							{access() === "locked"
								? T()("common.nothing.selected")
								: T()("fields.select.no.permission")}
						</p>
					</Match>
				</Switch>
			</div>
			<FieldFeedback
				id={props.id}
				describedBy={props.copy?.describedBy}
				errors={props.errors}
			/>
		</div>
	);
};

export default PickerField;
