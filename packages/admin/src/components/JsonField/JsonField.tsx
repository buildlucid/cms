import type { FieldError, FieldValue, InternalDocumentField } from "@types";
import {
	type Component,
	createEffect,
	createMemo,
	createSignal,
	untrack,
} from "solid-js";
import LazyCodeEditor from "@/components/CodeEditor/LazyCodeEditor";
import { FieldLabelMarkers } from "@/components/FieldLabelMarkers/FieldLabelMarkers";
import { useBrickStore } from "@/hooks/useBrickStore/useBrickStore";
import { useFieldRenderState } from "@/hooks/useFieldRenderState/useFieldRenderState";
import type { CollectionFieldConfigByType } from "@/types/collection-config";
import brickHelpers from "@/utils/brick-helpers";
import helpers from "@/utils/helpers";

interface JsonFieldProps {
	state: {
		fieldConfig: CollectionFieldConfigByType<"json">;
		fieldData?: InternalDocumentField;
		groupRef?: string;
		repeaterKey?: string;
		fieldError: FieldError | undefined;
		altLocaleError: boolean;
		localized: boolean;
		fieldColumnIsMissing: boolean;
	};
}

type JsonFieldValue = Record<string, unknown> | unknown[] | null;

export const JsonField: Component<JsonFieldProps> = (props) => {
	// -------------------------------
	// State & Hooks
	const brickStore = useBrickStore();
	const [getValue, setValue] = createSignal("");
	const fieldRenderState = useFieldRenderState();

	// -------------------------------
	// Helpers
	const stringifyJsonFieldValue = (value: JsonFieldValue | undefined) => {
		if (value === null || value === undefined) return "";
		return JSON.stringify(value, null, 2);
	};
	const compactJsonFieldValue = (value: JsonFieldValue | undefined) => {
		if (value === null || value === undefined) return "";
		return JSON.stringify(value);
	};
	const parseJsonFieldValue = (value: string): FieldValue => {
		if (value.trim() === "") return null;
		return JSON.parse(value) as FieldValue;
	};

	// -------------------------------
	// Memos
	const fieldData = createMemo(() => {
		return props.state.fieldData;
	});
	const fieldValue = createMemo(() => {
		return brickHelpers.getFieldValue<JsonFieldValue>({
			fieldData: fieldData(),
			fieldConfig: props.state.fieldConfig,
			contentLocale: fieldRenderState.contentLocale(),
		});
	});
	const disabled = createMemo(
		() => props.state.fieldConfig.ui?.disabled || brickStore.get.locked,
	);

	// -------------------------------
	// Effects
	createEffect(
		() => {
			const storeVal = fieldValue();
			return [
				compactJsonFieldValue(storeVal),
				stringifyJsonFieldValue(storeVal),
			] as const;
		},
		([compact, formatted]) => {
			const current = untrack(getValue);
			if (current.trim() === "" && compact === "") return;
			try {
				if (JSON.stringify(JSON.parse(current)) === compact) return;
			} catch {}

			setValue(formatted);
		},
	);

	// -------------------------------
	// Render
	return (
		<LazyCodeEditor
			language="json"
			lint
			format
			id={brickHelpers.customFieldId({
				scope: brickStore.idPrefix,
				key: props.state.fieldConfig.key,
				brickIndex: fieldRenderState.brickIndex(),
				groupRef: props.state.groupRef,
			})}
			value={getValue()}
			onChange={(value) => {
				setValue(value);
				try {
					const parsedValue = parseJsonFieldValue(value);
					brickStore.get.setFieldValue({
						brickIndex: fieldRenderState.brickIndex(),
						fieldConfig: props.state.fieldConfig,
						key: props.state.fieldConfig.key,
						ref: props.state.groupRef,
						repeaterKey: props.state.repeaterKey,
						value: parsedValue,
						contentLocale: fieldRenderState.contentLocale(),
					});
				} catch {
					// store retains last valid JSON
				}
			}}
			name={props.state.fieldConfig.key}
			label={helpers.getLocaleValue({
				value: props.state.fieldConfig.details.label,
			})}
			description={helpers.getLocaleValue({
				value: props.state.fieldConfig.details.description,
			})}
			placeholder={helpers.getLocaleValue({
				value: props.state.fieldConfig.details.placeholder,
			})}
			disabled={disabled()}
			errors={props.state.fieldError}
			required={props.state.fieldConfig.validation?.required || false}
			labelStart={
				<FieldLabelMarkers
					altLocaleError={props.state.altLocaleError}
					localized={props.state.localized}
					fieldColumnIsMissing={props.state.fieldColumnIsMissing}
				/>
			}
		/>
	);
};
