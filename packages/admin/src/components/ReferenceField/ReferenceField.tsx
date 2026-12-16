import type { JSX } from "@solidjs/web";
import type { RelationFieldValue } from "@types";
import type { IconTypes } from "solid-icons";
import { type Accessor, createMemo, createUniqueId, For, Show } from "solid-js";
import DragDrop, {
	type DragDropControls,
} from "@/components/DragDrop/DragDrop";
import PickerActions from "@/components/PickerField/parts/PickerActions";
import PickerField, {
	type PickerFieldProps,
} from "@/components/PickerField/PickerField";
import RelationCount from "@/components/RelationCount/RelationCount";
import { moveArrayItem } from "@/utils/array-helpers";
import { normalizeFieldErrors } from "@/utils/error-helpers";
import { getDocumentKey } from "@/utils/relation-field-helpers";
import type { ReferenceRowState } from "./parts/ReferenceRow";

type ReferenceValue = number | RelationFieldValue;

export interface ReferenceFieldProps<
	Ref,
	Value extends ReferenceValue = number,
> extends PickerFieldProps {
	value: Value[] | undefined;
	refs: Accessor<Ref[] | undefined>;
	onChange: (value: Value[], refs: Ref[]) => void;
	multiple?: boolean;
	minItems?: number;
	maxItems?: number;
}

const valueKey = (value: ReferenceValue) =>
	typeof value === "number" ? String(value) : getDocumentKey(value);

/** Use the stored order even while the editor is fetching previews or some are unavailable. */
const ReferenceField = <
	Ref extends { id: number },
	Value extends ReferenceValue,
>(
	props: ReferenceFieldProps<Ref, Value> & {
		icon: IconTypes;
		selectLabel: string;
		editLabel?: string;
		removeLabel?: string;
		onSelect: () => void;
		additionalAction?: JSX.Element;
		refKey?: (ref: Ref) => string;
		children: (
			value: Value,
			ref: Accessor<Ref | undefined>,
			row: ReferenceRowState,
		) => JSX.Element;
	},
) => {
	// ----------------------------------------
	// Memos
	const items = createMemo(() => props.value ?? []);
	const keys = createMemo(() => items().map(valueKey));
	const refs = createMemo(
		() =>
			new Map(
				props
					.refs()
					?.map((ref) => [props.refKey?.(ref) ?? String(ref.id), ref]),
			),
	);
	const errors = createMemo(() => normalizeFieldErrors(props.errors));
	const canReorder = () =>
		props.multiple && !props.disabled && items().length > 1;

	// ----------------------------------------
	// Functions
	const update = (values: Value[]) => {
		if (props.disabled || values === items()) return;
		props.onChange(
			values,
			values.flatMap((value) => refs().get(valueKey(value)) ?? []),
		);
	};
	const reorder = (from: string, to: string) => {
		if (!canReorder()) return;
		update(moveArrayItem(items(), keys().indexOf(from), keys().indexOf(to)));
	};

	// ----------------------------------------
	// Render
	const renderItem = (
		value: Value,
		index: Accessor<number>,
		dragDrop: DragDropControls,
	) => {
		const key = valueKey(value);
		const summaryId = createUniqueId();
		return props.children(value, () => refs().get(key), {
			key,
			summaryId,
			get dragDrop() {
				return canReorder() ? dragDrop : undefined;
			},
			get invalid() {
				return errors().some((error) => error.itemIndex === index());
			},
			get actions() {
				return (
					<PickerActions
						disabled={props.disabled}
						multiple={props.multiple}
						editLabel={props.editLabel}
						removeLabel={props.removeLabel}
						describedBy={props.multiple ? summaryId : undefined}
						onEdit={
							!props.multiple && props.canBrowse !== false
								? props.onSelect
								: undefined
						}
						onRemove={() =>
							update(items().filter((item) => valueKey(item) !== key))
						}
					/>
				);
			},
		});
	};
	return (
		<PickerField
			{...props}
			empty={items().length === 0}
			rightSlot={
				props.multiple &&
				(items().length > 0 || props.maxItems !== undefined) ? (
					<RelationCount
						count={items().length}
						min={props.minItems}
						max={props.maxItems}
					/>
				) : undefined
			}
		>
			<Show when={items().length > 0}>
				<DragDrop
					order={keys()}
					animationMode="web-animation"
					sortOrder={reorder}
				>
					{({ dragDrop }) => (
						<div class="flex min-w-0 flex-col gap-2">
							<For each={items()}>
								{(value, index) => renderItem(value, index, dragDrop)}
							</For>
						</div>
					)}
				</DragDrop>
			</Show>
		</PickerField>
	);
};

export default ReferenceField;
