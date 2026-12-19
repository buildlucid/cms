import { type Accessor, createMemo } from "solid-js";
import { isFilterValueEmpty } from "@/components/FilterPanel/preset-state";
import { operatorsForFieldType } from "@/utils/document-filter-fields";
import type { QueryControlsProps } from "./QueryToolbar";

/** Search and the filter builder edit the same condition. Only plain contains filters can be edited inline. */
export const createListSearch = (
	props: QueryControlsProps,
	search: Accessor<boolean | string | undefined>,
) => {
	const field = createMemo(() => {
		const key = search();
		if (!key) return;
		return props.filterFields?.find(
			(field) =>
				(key === true || field.key === key) &&
				(field.operators ?? operatorsForFieldType(field.type)).includes(
					"contains",
				),
		);
	});
	const advanced = createMemo(() => {
		const target = field();
		if (!target) return false;
		if (props.queryState.orFilterGroups().length > 0) return true;
		const filter = props.queryState.getFilter(target.key);
		return (
			filter?.operator !== "contains" &&
			(filter?.operator !== undefined || !isFilterValueEmpty(filter?.value))
		);
	});
	const count = createMemo(() => {
		const groups = props.queryState.orFilterGroups();
		if (groups.length) return groups.flat().length;
		const key = advanced() ? undefined : field()?.key;
		return (
			props.filterFields?.filter(
				(field) =>
					field.key !== key &&
					!isFilterValueEmpty(props.queryState.getFilter(field.key)?.value),
			).length ?? 0
		);
	});
	return { field, advanced, count };
};
