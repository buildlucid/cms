import T from "@/translations";
import type { CollectionFieldConfigByType } from "@/types/collection-config";
import helpers from "@/utils/helpers";

/** Use the collection's wording in the editor, filters and document summaries. */
export const checkboxLabel = (
	field: CollectionFieldConfigByType<"checkbox">,
	checked: boolean,
) =>
	helpers.getLocaleValue({
		value: checked ? field.details.true : field.details.false,
	}) || (checked ? T()("common.yes") : T()("common.no"));
