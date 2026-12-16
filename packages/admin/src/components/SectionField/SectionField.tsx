import type { FieldError, InternalDocumentField } from "@types";
import classNames from "classnames";
import {
	type Accessor,
	type Component,
	createMemo,
	createUniqueId,
	For,
	Show,
} from "solid-js";
import { FieldErrorBadge } from "@/components/FieldErrorBadge/FieldErrorBadge";
import { FieldGroupLabel } from "@/components/FieldGroup/FieldGroupLabel";
import type { CollectionFieldConfigByType } from "@/types/collection-config";
import type { DynamicFieldRenderer } from "@/types/custom-fields";
import type { FieldConditionScope } from "@/utils/field-condition-helpers";
import helpers from "@/utils/helpers";
import {
	countFieldErrorsForKeys,
	getStructuralFieldKeys,
} from "@/utils/structural-field-helpers";

interface SectionFieldProps {
	renderField: DynamicFieldRenderer;
	fieldConfig: CollectionFieldConfigByType<"section">;
	fields: InternalDocumentField[];
	fieldsByKey?: Accessor<Map<string, InternalDocumentField>>;
	fieldErrors: FieldError[];
	conditionScopes?: Accessor<FieldConditionScope[]>;
	groupRef?: string;
	groupPath?: string;
	repeaterKey?: string;
	repeaterDepth?: number;
	pathPrefix?: Array<string | number>;
}

export const SectionField: Component<SectionFieldProps> = (props) => {
	// -------------------------------
	// State & Hooks
	const id = createUniqueId();

	// -------------------------------
	// Memos
	const fieldConfig = createMemo(() => props.fieldConfig);
	const label = createMemo(() =>
		helpers.getLocaleValue({
			value: fieldConfig().details?.label,
		}),
	);
	const summary = createMemo(() =>
		helpers.getLocaleValue({
			value: fieldConfig().details?.description,
		}),
	);
	const structuralFieldKeys = createMemo(() =>
		getStructuralFieldKeys(fieldConfig().fields),
	);
	const errorCount = createMemo(() =>
		countFieldErrorsForKeys(props.fieldErrors, structuralFieldKeys()),
	);
	const hasHeader = createMemo(
		() => Boolean(label() || summary()) || errorCount() > 0,
	);

	// -------------------------------
	// Render
	return (
		<div
			class={classNames(
				"w-full overflow-hidden rounded-md border border-border bg-card",
				{
					"border-danger-low-border": errorCount() > 0,
				},
			)}
			role={label() ? "group" : undefined}
			aria-labelledby={label() ? `${id}-label` : undefined}
			aria-describedby={label() && summary() ? `${id}-description` : undefined}
			aria-invalid={errorCount() > 0 ? "true" : undefined}
		>
			<Show when={hasHeader()}>
				<div
					class={classNames("field-group-header", {
						"bg-linear-to-r from-danger-low to-input": errorCount() > 0,
					})}
				>
					<FieldGroupLabel id={id} label={label()} description={summary()} />
					<FieldErrorBadge count={errorCount()} />
				</div>
			</Show>
			<div
				class={classNames("field-grid p-3 md:p-4", {
					"border-t border-border": hasHeader(),
				})}
			>
				<For keyed={false} each={fieldConfig().fields}>
					{(config) => (
						<props.renderField
							fieldConfig={config()}
							fields={props.fields}
							fieldsByKey={props.fieldsByKey}
							fieldErrors={props.fieldErrors}
							conditionScopes={props.conditionScopes}
							groupRef={props.groupRef}
							groupPath={props.groupPath}
							repeaterKey={props.repeaterKey}
							repeaterDepth={props.repeaterDepth}
							pathPrefix={props.pathPrefix}
						/>
					)}
				</For>
			</div>
		</div>
	);
};
