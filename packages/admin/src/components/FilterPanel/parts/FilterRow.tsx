import { TbOutlineMinus, TbOutlinePlus } from "solid-icons/tb";
import { type Component, createMemo, Match, Switch } from "solid-js";
import Button from "@/components/Button/Button";
import Select from "@/components/Select/Select";
import type { FilterValue } from "@/hooks/useQueryState/useQueryState";
import T from "@/translations";
import {
	type FilterField,
	type FilterOperator,
	filterValueInputType,
	isEntityPickerFieldType,
	operatorLabel,
	operatorsForFieldType,
} from "@/utils/document-filter-fields";
import { CommitInput } from "./CommitInput";
import { EntityValue } from "./EntityValue";

export interface FilterRowProps {
	id: string;
	field?: FilterField;
	operator?: FilterOperator;
	value: FilterValue;
	fieldOptions: Array<{ value: string; label: string }>;
	onFieldChange: (key: string) => void;
	onOperatorChange: (operator: FilterOperator) => void;
	onValueCommit: (value: FilterValue) => void;
	onAddRow: () => void;
	canAddRow: boolean;
	addRowDisabledReason?: string;
	onRemove: () => void;
}

const valueToInputString = (value: FilterValue): string => {
	if (value === undefined || typeof value === "boolean") return "";
	if (Array.isArray(value)) return value.join(",");
	return String(value);
};

export const FilterRow: Component<FilterRowProps> = (props) => {
	// ----------------------------------
	// Memos
	const operatorOptions = createMemo(() => {
		const field = props.field;
		if (!field) return [];
		return (field.operators ?? operatorsForFieldType(field.type)).map(
			(operator) => ({
				value: operator,
				label: operatorLabel(operator),
			}),
		);
	});
	const booleanOptions = createMemo(() => [
		{ value: "1", label: props.field?.trueLabel ?? T()("common.yes") },
		{ value: "0", label: props.field?.falseLabel ?? T()("common.no") },
	]);
	const booleanValue = createMemo(() => {
		if (props.value === true) return "1";
		if (props.value === false) return "0";
		return undefined;
	});
	const textInputType = createMemo(() => filterValueInputType(props.field));
	const entityPickerField = createMemo(() => {
		const field = props.field;
		if (!field) return undefined;
		return isEntityPickerFieldType(field.type) ? field : undefined;
	});
	const removeRowTitle = createMemo(() => T()("filter.section.remove.row"));
	const addRowTitle = createMemo(() =>
		props.canAddRow
			? T()("filter.section.add.row")
			: (props.addRowDisabledReason ?? T()("filter.section.add.row")),
	);

	// ----------------------------------
	// Render
	return (
		<div class="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-2 @sm/filters:grid-cols-[repeat(2,minmax(0,1fr))_auto] @2xl/filters:grid-cols-[repeat(3,minmax(0,1fr))_auto]">
			<div class="col-span-full min-w-0 @2xl/filters:col-auto">
				<Select
					id={`${props.id}-field`}
					name={`${props.id}-field`}
					value={props.field?.key}
					onChange={(value) => {
						if (value === undefined || value === props.field?.key) return;
						props.onFieldChange(value);
					}}
					options={props.fieldOptions}
					aria-label={T()("filter.section.where")}
					placeholder={
						props.field !== undefined
							? false
							: T()("filter.section.select.field")
					}
				/>
			</div>
			<div class="col-span-full min-w-0 @sm/filters:col-auto">
				<Select
					id={`${props.id}-operator`}
					name={`${props.id}-operator`}
					value={props.operator}
					onChange={(value) => {
						if (value === undefined || value === props.operator) return;
						props.onOperatorChange(value);
					}}
					options={operatorOptions()}
					aria-label={T()("filter.section.operator")}
					placeholder={T()("filter.section.operator")}
					disabled={props.field === undefined}
				/>
			</div>
			<div class="min-w-0">
				<Switch
					fallback={
						<CommitInput
							id={`${props.id}-value`}
							name={`${props.id}-value`}
							type={textInputType()}
							value={valueToInputString(props.value)}
							onCommit={(value) => props.onValueCommit(value)}
							disabled={props.field === undefined}
							placeholder={T()("filter.section.value")}
						/>
					}
				>
					<Match when={props.field?.type === "checkbox"}>
						<Select
							id={`${props.id}-value`}
							name={`${props.id}-value`}
							value={booleanValue()}
							onChange={(value) => {
								props.onValueCommit(
									value === undefined ? undefined : value === "1",
								);
							}}
							options={booleanOptions()}
							aria-label={T()("filter.section.value")}
							clearable={true}
						/>
					</Match>
					<Match when={props.field?.type === "select"}>
						<Select
							id={`${props.id}-value`}
							name={`${props.id}-value`}
							value={valueToInputString(props.value) || undefined}
							onChange={(value) => {
								props.onValueCommit(value === undefined ? "" : String(value));
							}}
							options={props.field?.options ?? []}
							aria-label={T()("filter.section.value")}
							clearable={true}
						/>
					</Match>
					<Match when={entityPickerField()}>
						{(field) => (
							<EntityValue
								id={`${props.id}-value`}
								field={field()}
								value={props.value}
								onCommit={(value) => props.onValueCommit(value)}
							/>
						)}
					</Match>
				</Switch>
			</div>
			<div class="flex items-center gap-2">
				<Button
					variant="outline"
					size="md"
					shape="square"
					type="button"
					onClick={props.onRemove}
					tooltip={removeRowTitle()}
					aria-label={removeRowTitle()}
				>
					<TbOutlineMinus size={14} />
				</Button>
				<Button
					variant="outline"
					size="md"
					shape="square"
					type="button"
					onClick={props.onAddRow}
					disabled={!props.canAddRow}
					tooltip={addRowTitle()}
					aria-label={addRowTitle()}
				>
					<TbOutlinePlus size={14} />
				</Button>
			</div>
		</div>
	);
};
