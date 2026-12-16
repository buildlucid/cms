import type { FieldError, InternalDocumentField } from "@types";
import classNames from "classnames";
import { TbOutlinePlus } from "solid-icons/tb";
import {
	type Accessor,
	type Component,
	createMemo,
	For,
	Match,
	Show,
	Switch,
} from "solid-js";
import Button from "@/components/Button/Button";
import DragDrop from "@/components/DragDrop/DragDrop";
import { fieldFeedback } from "@/components/Field/utils/field-feedback";
import { FieldErrorBadge } from "@/components/FieldErrorBadge/FieldErrorBadge";
import { FieldGroupLabel } from "@/components/FieldGroup/FieldGroupLabel";
import { FormErrorMessage } from "@/components/FormErrorMessage/FormErrorMessage";
import RelationCount from "@/components/RelationCount/RelationCount";
import { useBrickStore } from "@/hooks/useBrickStore/useBrickStore";
import { useDocumentLocalization } from "@/hooks/useDocumentLocalization/useDocumentLocalization";
import { useFieldRenderState } from "@/hooks/useFieldRenderState/useFieldRenderState";
import T from "@/translations/index";
import type { CollectionFieldConfigByType } from "@/types/collection-config";
import type { DynamicFieldRenderer } from "@/types/custom-fields";
import brickHelpers from "@/utils/brick-helpers";
import type { FieldConditionScope } from "@/utils/field-condition-helpers";
import helpers from "@/utils/helpers";
import { focusAfterStructureAddition } from "@/utils/preview-focus-dom";
import { countFieldErrors } from "@/utils/structural-field-helpers";
import { GroupBody } from "./parts/GroupBody";

interface RepeaterFieldProps {
	renderField: DynamicFieldRenderer;
	fieldConfig: CollectionFieldConfigByType<"repeater">;
	fieldData?: InternalDocumentField;
	groupRef?: string;
	groupPath?: string;
	parentRepeaterKey?: string;
	repeaterDepth: number;
	fieldPath: Array<string | number>;
	fieldError: FieldError | undefined;
	conditionScopes?: Accessor<FieldConditionScope[]>;
}

export const RepeaterField: Component<RepeaterFieldProps> = (props) => {
	// -------------------------------
	// State & Hooks
	const brickStore = useBrickStore();
	const fieldRenderState = useFieldRenderState();
	const localization = useDocumentLocalization();

	// -------------------------------
	// Memos
	const fieldConfig = createMemo(() => props.fieldConfig);
	const description = createMemo(() =>
		helpers.getLocaleValue({ value: fieldConfig().details?.description }),
	);
	const groups = createMemo(() => props.fieldData?.groups || []);
	const groupRefs = createMemo(() => groups().map((group) => group.ref));
	const minGroups = createMemo(() => fieldConfig().validation?.minGroups);
	const maxGroups = createMemo(() => fieldConfig().validation?.maxGroups);
	const canAddGroup = createMemo(() => {
		const max = maxGroups();
		return max === undefined || groups().length < max;
	});
	const dragDropKey = createMemo(() => {
		return `${fieldConfig().key}-${props.parentRepeaterKey || ""}-${
			props.groupRef || ""
		}`;
	});
	//* locale-limited proposals keep the stored items, so they can't add, move or remove any
	const disabled = createMemo(
		() =>
			!canAddGroup() ||
			fieldConfig().ui?.disabled ||
			brickStore.get.locked ||
			localization.editableLocales() !== null,
	);
	const groupErrors = createMemo(() => {
		return props.fieldError?.groupErrors || [];
	});
	const errorCount = createMemo(() =>
		countFieldErrors(props.fieldError ? [props.fieldError] : []),
	);
	const groupsByRef = createMemo(() => {
		return new Map(groups().map((group) => [group.ref, group]));
	});
	const fieldId = createMemo(() =>
		brickHelpers.customFieldId({
			scope: brickStore.idPrefix,
			key: fieldConfig().key,
			brickIndex: fieldRenderState.brickIndex(),
			groupRef: props.groupRef,
		}),
	);

	// -------------------------------
	// Functions
	const buildGroupPath = (index: number) => {
		if (props.groupPath) return `${props.groupPath}.${index}`;
		return `${index}`;
	};
	const addGroup = () => {
		const ref = brickStore.get.addRepeaterGroup({
			open: true,
			brickIndex: fieldRenderState.brickIndex(),
			fieldConfig: fieldConfig().fields,
			key: fieldConfig().key,
			ref: props.groupRef,
			parentRepeaterKey: props.parentRepeaterKey,
			locales: fieldRenderState.contentLocales(),
		});
		if (ref) focusAfterStructureAddition(ref);
	};

	// -------------------------------
	// Render
	return (
		<fieldset
			data-structure-list
			id={fieldId()}
			class="min-w-0"
			aria-labelledby={`${fieldId()}-label`}
			{...fieldFeedback({
				id: fieldId(),
				description: description(),
				errors: props.fieldError,
			})}
		>
			<div
				class={classNames(
					"w-full overflow-hidden rounded-md border border-border bg-card",
					{
						"border-danger-low-border": errorCount() > 0,
					},
				)}
			>
				<div
					class={classNames("field-group-header", {
						"bg-linear-to-r from-danger-low to-input": errorCount() > 0,
					})}
				>
					<FieldGroupLabel
						id={fieldId()}
						label={helpers.getLocaleValue({
							value: fieldConfig().details?.label,
							fallback: fieldConfig().key,
						})}
						description={description()}
					/>
					<div class="flex shrink-0 items-center gap-2">
						<FieldErrorBadge count={errorCount()} />
						<Show when={minGroups() !== undefined || maxGroups() !== undefined}>
							<RelationCount
								count={groups().length}
								min={minGroups()}
								max={maxGroups()}
							/>
						</Show>
					</div>
				</div>
				{/* Repeater Body */}
				<Switch>
					<Match when={groups().length > 0}>
						<DragDrop
							order={groupRefs()}
							sortOrder={(ref, targetRef) => {
								brickStore.get.moveRepeaterGroup({
									brickIndex: fieldRenderState.brickIndex(),
									repeaterKey: fieldConfig().key,
									groupRef: ref,
									index: groupRefs().indexOf(targetRef),
									ref: props.groupRef,
									parentRepeaterKey: props.parentRepeaterKey,
								});
							}}
							onDragChange={(drag) => {
								brickStore.set((store) => {
									store.structureDrag = drag
										? {
												repeater: {
													brickIndex: fieldRenderState.brickIndex(),
													path: props.fieldPath,
												},
												from: groupRefs().indexOf(drag.ref),
												over: groupRefs().indexOf(drag.over),
											}
										: null;
								});
							}}
						>
							{({ dragDrop }) => (
								<div class="w-full border-t border-border bg-card divide-y divide-border">
									<For each={groupRefs()}>
										{(groupRef, i) => (
											<GroupBody
												renderField={props.renderField}
												fieldConfig={fieldConfig()}
												dragDropKey={dragDropKey()}
												groupRef={groupRef}
												groupPath={buildGroupPath(i())}
												pathPrefix={[...props.fieldPath, i()]}
												group={() => groupsByRef().get(groupRef)}
												dragDrop={dragDrop}
												repeaterKey={fieldConfig().key}
												groupIndex={i}
												repeaterDepth={props.repeaterDepth}
												parentRepeaterKey={props.parentRepeaterKey}
												parentRef={props.groupRef}
												groupErrors={groupErrors()}
												conditionScopes={props.conditionScopes}
											/>
										)}
									</For>
									<button
										type="button"
										class="flex min-h-11 w-full items-center justify-center gap-2 bg-input px-3 py-2 text-sm text-body transition-colors focus-ring-inset enabled:hover:bg-card-hover enabled:hover:text-title disabled:cursor-not-allowed disabled:opacity-50"
										data-structure-add
										aria-describedby={`${fieldId()}-label`}
										onClick={addGroup}
										disabled={disabled()}
									>
										<TbOutlinePlus
											size={14}
											class="text-icon"
											aria-hidden="true"
										/>
										<span>{T()("actions.add.entry")}</span>
									</button>
								</div>
							)}
						</DragDrop>
					</Match>
					<Match when={groups().length === 0}>
						<div class="w-full min-h-24 border-t border-dashed border-border bg-card p-4 dotted-background flex items-center justify-center text-center">
							<Button
								type="button"
								variant="outline"
								size="sm"
								data-structure-add
								aria-describedby={`${fieldId()}-label`}
								onClick={addGroup}
								disabled={disabled()}
							>
								<TbOutlinePlus size={14} aria-hidden="true" />
								{T()("actions.add.entry")}
							</Button>
						</div>
					</Match>
				</Switch>
			</div>
			<FormErrorMessage id={fieldId()} errors={props.fieldError} />
		</fieldset>
	);
};
