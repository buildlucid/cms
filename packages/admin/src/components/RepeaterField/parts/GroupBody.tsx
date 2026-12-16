import type { GroupError, InternalDocumentFieldGroup } from "@types";
import classNames from "classnames";
import { type Accessor, type Component, createMemo, For } from "solid-js";
import ConfirmIconButton from "@/components/ConfirmIconButton/ConfirmIconButton";
import type { DragDropControls } from "@/components/DragDrop/DragDrop";
import ReorderHandle from "@/components/DragDrop/ReorderHandle";
import { FieldErrorBadge } from "@/components/FieldErrorBadge/FieldErrorBadge";
import { FieldDisclosureIcon } from "@/components/FieldGroup/FieldDisclosureIcon";
import Pill from "@/components/Pill/Pill";
import { useBrickStore } from "@/hooks/useBrickStore/useBrickStore";
import { useDocumentLocalization } from "@/hooks/useDocumentLocalization/useDocumentLocalization";
import { useFieldAccess } from "@/hooks/useFieldAccess/useFieldAccess";
import { useFieldRenderState } from "@/hooks/useFieldRenderState/useFieldRenderState";
import {
	FieldScopeProvider,
	useFieldEnvironment,
} from "@/hooks/useFieldScope/useFieldScope";
import T from "@/translations";
import type { CollectionFieldConfigByType } from "@/types/collection-config";
import type { DynamicFieldRenderer } from "@/types/custom-fields";
import brickHelpers from "@/utils/brick-helpers";
import type { FieldConditionScope } from "@/utils/field-condition-helpers";
import helpers from "@/utils/helpers";
import {
	focusAfterStructureRemoval,
	getPreviewStructureId,
} from "@/utils/preview-focus-dom";
import {
	countFieldErrors,
	flattenStructuralScopeConfigs,
} from "@/utils/structural-field-helpers";

interface GroupBodyProps {
	renderField: DynamicFieldRenderer;
	fieldConfig: CollectionFieldConfigByType<"repeater">;
	groupRef: string;
	groupPath: string;
	pathPrefix: Array<string | number>;
	group: Accessor<InternalDocumentFieldGroup | undefined>;
	dragDrop: DragDropControls;
	repeaterKey: string;
	dragDropKey: string;
	groupIndex: Accessor<number>;
	repeaterDepth: number;
	parentRepeaterKey: string | undefined;
	parentRef: string | undefined;
	groupErrors: GroupError[];
	conditionScopes?: Accessor<FieldConditionScope[]>;
}

export const GroupBody: Component<GroupBodyProps> = (props) => {
	// -------------------------------
	// State & Hooks
	const brickStore = useBrickStore();
	const fieldRenderState = useFieldRenderState();
	const localization = useDocumentLocalization();
	//* the repeater's own access, which its items' fields can only narrow
	const repeaterAccess = useFieldAccess();
	const fieldEnvironment = useFieldEnvironment({
		contentLocale: fieldRenderState.contentLocale,
		collectionKey: fieldRenderState.collectionKey,
		locales: fieldRenderState.contentLocales,
	});

	// -------------------------------
	// Memos
	const group = createMemo(() => props.group());
	const ref = createMemo(() => props.groupRef);
	const groupPath = createMemo(() => props.groupPath);
	const parentRef = createMemo(() => props.parentRef);
	const parentRepeaterKey = createMemo(() => props.parentRepeaterKey);
	const repeaterKey = createMemo(() => props.repeaterKey);
	const configChildrenFields = createMemo(() => props.fieldConfig.fields);
	const nextRepeaterDepth = createMemo(() => props.repeaterDepth + 1);
	const groupFields = createMemo(() => {
		return group()?.fields || [];
	});
	const groupFieldsByKey = createMemo(() => {
		return new Map(groupFields().map((field) => [field.key, field]));
	});
	const flattenedConfigChildrenFields = createMemo(() =>
		flattenStructuralScopeConfigs(configChildrenFields() || []),
	);
	const conditionScopes = createMemo<FieldConditionScope[]>(() => [
		{
			configFields: flattenedConfigChildrenFields(),
			fields: groupFields(),
		},
		...(props.conditionScopes?.() ?? []),
	]);
	const groupOpen = createMemo(() => group()?.open === true);
	//* Keep each entry's controls mounted after its first expansion.
	const childrenMounted = createMemo<boolean>(
		(mounted = false) => mounted || groupOpen(),
	);
	const previewTriggerId = createMemo(
		() =>
			brickStore.idPrefix +
			getPreviewStructureId({
				brickIndex: fieldRenderState.brickIndex(),
				type: "group",
				path: props.pathPrefix,
			}),
	);
	const contentId = () => `${brickStore.idPrefix}group-content-${ref()}`;
	const disabled = createMemo(
		() =>
			props.fieldConfig.ui?.disabled ||
			brickStore.get.locked ||
			localization.editableLocales() !== null,
	);
	const groupError = createMemo(() => {
		return props.groupErrors.find((g) => {
			return g.ref === ref();
		});
	});
	const fieldErrors = createMemo(() => {
		return groupError()?.fields;
	});
	const errorCount = createMemo(() => countFieldErrors(fieldErrors() ?? []));
	const titlePreview = createMemo(() => {
		const firstTextConfig = flattenedConfigChildrenFields().find(
			(field) => field.type === "text" || field.type === "textarea",
		);

		if (!firstTextConfig) return "";

		const data = groupFieldsByKey().get(firstTextConfig.key);
		if (!data) return "";

		const value = brickHelpers.getFieldValue<string>({
			fieldData: data,
			fieldConfig: firstTextConfig,
			contentLocale: fieldRenderState.contentLocale(),
		});

		if (typeof value !== "string") return "";

		const trimmed = value.trim();
		if (!trimmed) return "";

		return trimmed.length > 60 ? `${trimmed.slice(0, 60)}…` : trimmed;
	});

	// -------------------------------
	// Functions
	const toggleDropdown = () => {
		brickStore.get.toggleGroupOpen({
			brickIndex: fieldRenderState.brickIndex(),
			repeaterKey: repeaterKey(),
			ref: ref(),
			parentRef: parentRef(),
			parentRepeaterKey: parentRepeaterKey(),
		});
	};

	// -------------------------------
	// Render
	return (
		<div
			style={{
				"view-transition-name": `${brickStore.idPrefix}group-item-${ref()}`,
			}}
			data-dragkey={props.dragDropKey}
			data-dragref={ref()}
			class={classNames("w-full", {
				"opacity-60": props.dragDrop.getDragging()?.ref === ref(),
			})}
		>
			<div
				class={classNames(
					"relative isolate flex w-full items-center gap-1 p-2 transition-colors hover:bg-row-hover",
					{
						"bg-danger-low": errorCount() > 0,
						"bg-card": errorCount() === 0,
						"ring-1 ring-inset ring-primary":
							props.dragDrop.getDraggingTarget()?.ref === ref(),
					},
				)}
			>
				<ReorderHandle
					{...props.dragDrop.getReorderProps(ref(), props.dragDropKey)}
					disabled={disabled()}
				/>
				<button
					type="button"
					id={previewTriggerId()}
					data-preview-focus-open={groupOpen() ? "true" : "false"}
					aria-expanded={groupOpen() ? "true" : "false"}
					aria-controls={contentId()}
					onClick={toggleDropdown}
					class="flex min-h-7 min-w-0 flex-1 items-center gap-2 text-start text-sm font-medium text-subtitle outline-none before:absolute before:inset-0 focus-visible:before:outline-2 focus-visible:before:-outline-offset-2 focus-visible:before:outline-primary"
				>
					<Pill variant="outline" class="shrink-0">
						#{props.groupIndex() + 1}
					</Pill>
					<span data-preview-focus-label class="truncate">
						{titlePreview() ||
							helpers.getLocaleValue({
								value: props.fieldConfig.details?.label,
								fallback: props.fieldConfig.key,
							})}
					</span>
				</button>
				<div class="relative flex shrink-0 items-center gap-1">
					<FieldErrorBadge count={errorCount()} compact />
					<ConfirmIconButton
						label={T()("actions.delete.named", {
							name:
								titlePreview() ||
								T()("actions.delete.item", {
									position: props.groupIndex() + 1,
								}),
						})}
						onConfirm={() => {
							focusAfterStructureRemoval(previewTriggerId());
							brickStore.get.removeRepeaterGroup({
								brickIndex: fieldRenderState.brickIndex(),
								repeaterKey: repeaterKey(),
								targetRef: ref(),
								ref: parentRef(),
								parentRepeaterKey: parentRepeaterKey(),
							});
						}}
						disabled={disabled()}
					/>
				</div>
				<FieldDisclosureIcon open={groupOpen()} />
			</div>
			<div id={contentId()} hidden={!groupOpen()} class="bg-background">
				<FieldScopeProvider
					environment={fieldEnvironment}
					level={{
						brickIndex: fieldRenderState.brickIndex,
						groupRef: ref(),
						repeaterKey: repeaterKey(),
						configs: configChildrenFields,
						fields: groupFields,
						errors: fieldErrors,
						access: repeaterAccess,
					}}
				>
					<div class="border-t border-border field-grid p-3 md:p-4">
						<For
							keyed={false}
							each={childrenMounted() ? configChildrenFields() : []}
						>
							{(config) => (
								<props.renderField
									fieldConfig={config()}
									fields={groupFields()}
									fieldsByKey={groupFieldsByKey}
									groupRef={ref()}
									groupPath={groupPath()}
									repeaterKey={repeaterKey()}
									repeaterDepth={nextRepeaterDepth()}
									pathPrefix={props.pathPrefix}
									fieldErrors={fieldErrors() || []}
									conditionScopes={conditionScopes}
								/>
							)}
						</For>
					</div>
				</FieldScopeProvider>
			</div>
		</div>
	);
};
