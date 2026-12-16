import type { FieldError } from "@types";
import classNames from "classnames";
import { type Component, createMemo } from "solid-js";
import { FieldErrorBadge } from "@/components/FieldErrorBadge/FieldErrorBadge";
import Tabs, { type TabsItem } from "@/components/Tabs/Tabs";
import { useFieldRenderState } from "@/hooks/useFieldRenderState/useFieldRenderState";
import T from "@/translations";
import type { CollectionFieldConfigByType } from "@/types/collection-config";
import helpers from "@/utils/helpers";
import { getPreviewStructureId } from "@/utils/preview-focus-dom";
import {
	countFieldErrorsForKeys,
	getStructuralFieldKeys,
} from "@/utils/structural-field-helpers";

/** Collection tabs span the page. A brick uses an inset switcher beside its own fields. */
export const TabField: Component<{
	tabs: CollectionFieldConfigByType<"tab">[];
	setActiveTab: (key: string) => void;
	getActiveTab: () => string | undefined;
	fieldErrors: FieldError[];
	isCollection: boolean;
}> = (props) => {
	// ----------------------------------------
	// State & Hooks
	const fieldRenderState = useFieldRenderState();

	// ----------------------------------------
	// Memos
	const items = createMemo<TabsItem[]>(() =>
		props.tabs.map((tab) => {
			const errorCount = countFieldErrorsForKeys(
				props.fieldErrors,
				getStructuralFieldKeys(tab.fields),
			);
			return {
				value: tab.key,
				id: getPreviewStructureId({
					brickIndex: fieldRenderState.brickIndex(),
					type: "tab",
					key: tab.key,
					pathPrefix: [],
				}),
				label: (
					<>
						{helpers.getLocaleValue({ value: tab.details?.label })}
						<FieldErrorBadge count={errorCount} compact />
					</>
				),
				invalid: errorCount > 0,
			};
		}),
	);

	// ----------------------------------------
	// Render
	return (
		<Tabs.Root
			items={items()}
			value={props.getActiveTab()}
			onChange={props.setActiveTab}
			label={T()("common.fields")}
			variant={props.isCollection ? "underline" : "segmented"}
			size={props.isCollection ? "md" : "sm"}
			class={classNames("col-span-12 mb-1", {
				"-mx-4 -mt-4 [--tabs-inset:1rem] md:-mx-6 md:-mt-6 md:[--tabs-inset:1.5rem]":
					props.isCollection,
			})}
		/>
	);
};
