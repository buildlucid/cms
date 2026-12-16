import type { FieldError, InternalDocumentField } from "@types";
import { type Component, createMemo, Show } from "solid-js";
import CheckboxControl from "@/components/Checkbox/parts/CheckboxControl";
import Field from "@/components/Field/Field";
import { FieldLabelMarkers } from "@/components/FieldLabelMarkers/FieldLabelMarkers";
import { useBrickStore } from "@/hooks/useBrickStore/useBrickStore";
import { useFieldRenderState } from "@/hooks/useFieldRenderState/useFieldRenderState";
import type { CollectionFieldConfigByType } from "@/types/collection-config";
import brickHelpers from "@/utils/brick-helpers";
import { checkboxLabel } from "@/utils/checkbox-label";
import helpers from "@/utils/helpers";

interface CheckboxFieldProps {
	state: {
		fieldConfig: CollectionFieldConfigByType<"checkbox">;
		fieldData?: InternalDocumentField;
		groupRef?: string;
		repeaterKey?: string;
		fieldError: FieldError | undefined;
		altLocaleError: boolean;
		localized: boolean;
		fieldColumnIsMissing: boolean;
	};
}

export const CheckboxField: Component<CheckboxFieldProps> = (props) => {
	// -------------------------------
	// State & Hooks
	const brickStore = useBrickStore();
	const fieldRenderState = useFieldRenderState();

	// -------------------------------
	// Memos
	const fieldValue = createMemo(() => {
		return brickHelpers.getFieldValue<boolean>({
			fieldData: props.state.fieldData,
			fieldConfig: props.state.fieldConfig,
			contentLocale: fieldRenderState.contentLocale(),
		});
	});
	const disabled = createMemo(
		() => props.state.fieldConfig.ui?.disabled || brickStore.get.locked,
	);
	const id = createMemo(() =>
		brickHelpers.customFieldId({
			scope: brickStore.idPrefix,
			key: props.state.fieldConfig.key,
			brickIndex: fieldRenderState.brickIndex(),
			groupRef: props.state.groupRef,
		}),
	);
	const required = createMemo(
		() => props.state.fieldConfig.validation?.required || false,
	);
	const description = createMemo(() =>
		helpers.getLocaleValue({
			value: props.state.fieldConfig.details.description,
		}),
	);
	const label = createMemo(() =>
		helpers.getLocaleValue({
			value: props.state.fieldConfig.details.label,
			fallback: props.state.fieldConfig.key,
		}),
	);

	// -------------------------------
	// Render
	return (
		<Field.Root
			id={id()}
			required={required()}
			disabled={disabled()}
			errors={props.state.fieldError}
		>
			<Field.Label
				start={
					<FieldLabelMarkers
						altLocaleError={props.state.altLocaleError}
						localized={props.state.localized}
						fieldColumnIsMissing={props.state.fieldColumnIsMissing}
					/>
				}
			>
				{label()}
			</Field.Label>
			<CheckboxControl
				id={id()}
				name={props.state.fieldConfig.key}
				value={fieldValue() ?? false}
				onChange={(value) => {
					brickStore.get.setFieldValue({
						brickIndex: fieldRenderState.brickIndex(),
						fieldConfig: props.state.fieldConfig,
						key: props.state.fieldConfig.key,
						ref: props.state.groupRef,
						repeaterKey: props.state.repeaterKey,
						value,
						contentLocale: fieldRenderState.contentLocale(),
					});
				}}
				stateLabel={checkboxLabel(
					props.state.fieldConfig,
					fieldValue() ?? false,
				)}
				description={description()}
				errors={props.state.fieldError}
				variant="button"
				required={required()}
				disabled={disabled()}
			/>
			<Field.Error />
			<Show when={description()}>
				{(value) => <Field.Description>{value()}</Field.Description>}
			</Show>
		</Field.Root>
	);
};
