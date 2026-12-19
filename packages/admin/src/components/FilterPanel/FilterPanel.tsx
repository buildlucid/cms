import classNames from "classnames";
import { TbOutlinePlus } from "solid-icons/tb";
import {
	type Component,
	createEffect,
	createMemo,
	createSignal,
	createUniqueId,
	For,
	flush,
	Show,
	untrack,
} from "solid-js";
import Button from "@/components/Button/Button";
import { focusFilterToggle } from "@/components/FilterToggle/FilterToggle";
import type {
	FilterValue,
	OrFilterCondition,
	OrFilterGroups,
	QueryStateResponse,
} from "@/hooks/useQueryState/useQueryState";
import T from "@/translations";
import {
	type FilterField,
	type FilterOperator,
	operatorsForFieldType,
} from "@/utils/document-filter-fields";
import { FilterRow } from "./parts/FilterRow";
import {
	type FilterPreset,
	isFilterPresetActive,
	isFilterValueEmpty,
} from "./preset-state";
import { formatFilterLabel } from "./utils/filter-fields";

type RowRef =
	| { source: "top"; key: string }
	| { source: "or"; groupIndex: number; conditionIndex: number }
	| { source: "draft"; draftId: number };

interface RowModel {
	ref: RowRef;
	groupTag: string;
	fieldKey?: string;
	operator?: string;
	value: FilterValue;
}

interface DraftRow {
	draftId: number;
	target: number | "new";
	newGroupId?: number;
	key?: string;
	operator?: FilterOperator;
	value: FilterValue;
}

export type {
	FilterField,
	FilterFieldType,
	FilterOperator,
} from "@/utils/document-filter-fields";
export type { FilterPreset } from "./preset-state";

const toolbarPadding = {
	none: "md:px-6",
	sm: "-mx-4 -mb-4 mt-1.5 md:mt-3.5",
	md: "-mx-4 -mb-4 mt-1.5 md:-mx-6 md:-mb-6 md:mt-3.5 md:px-6",
};

export type FilterPanelPadding = keyof typeof toolbarPadding;

export interface FilterPanelProps {
	open: boolean;
	onOpenChange: (_open: boolean) => void;
	/** What is being filtered, shown in the heading. */
	subject: string;
	/** Shows `subject` as given, instead of sentence case. */
	preserveSubjectCase?: boolean;
	fields: FilterField[];
	queryState: QueryStateResponse;
	/** Surrounding padding to offset when attached to a toolbar. @default "md" */
	padding?: FilterPanelPadding;
	/** Shows the panel as a standalone card, rather than attached to a toolbar. */
	embedded?: boolean;
	/** Shows preset buttons when multiple presets exist; clicking the active preset restores defaults or clears filters if it is the default. */
	presets?: FilterPreset[];
	onReset?: () => void;
	class?: string;
}

const identity = (ref: RowRef): string => {
	if (ref.source === "top") return `top:${ref.key}`;
	if (ref.source === "or") return `or:${ref.groupIndex}:${ref.conditionIndex}`;
	return `draft:${ref.draftId}`;
};

const draftNewGroupId = (draft: DraftRow): number =>
	draft.newGroupId ?? draft.draftId;

/**
 * A panel for building filters on a list. Filters within a group all have to
 * match, and a result can match any group.
 *
 * @example
 * ```tsx
 * import { FilterPanel } from "@lucidcms/admin/components";
 * import { useTranslation } from "@lucidcms/admin/hooks";
 *
 * const { t } = useTranslation();
 *
 * return (
 * 	<FilterPanel
 * 		open={filtersOpen()}
 * 		onOpenChange={setFiltersOpen}
 * 		subject={t("redirects.title")}
 * 		fields={[
 * 			{ key: "from", label: t("redirects.from"), type: "text" },
 * 			{ key: "createdAt", label: t("common.created.at"), type: "date" },
 * 		]}
 * 		queryState={queryState}
 * 		embedded
 * 	/>
 * );
 * ```
 */
const FilterPanel: Component<FilterPanelProps> = (props) => {
	// ----------------------------------
	// State
	const panelId = createUniqueId();
	let nextDraftId = 0;
	const [drafts, setDrafts] = createSignal<DraftRow[]>([]);
	const [rowOrder, setRowOrder] = createSignal<string[]>([]);

	// ----------------------------------
	// Memos
	const hasPresets = () => (props.presets?.length ?? 0) > 0;
	const title = createMemo(() =>
		T()("filter.section.title", {
			subject: props.preserveSubjectCase
				? props.subject
				: formatFilterLabel(props.subject, "heading"),
		}),
	);
	const fieldsByKey = createMemo(
		() => new Map(props.fields.map((field) => [field.key, field])),
	);
	const singleMode = createMemo(
		() => props.queryState.orFilterGroups().length === 0,
	);
	const topConditions = createMemo<OrFilterCondition[]>(() => {
		const result: OrFilterCondition[] = [];
		for (const [key, state] of props.queryState.filterStates()) {
			if (!fieldsByKey().has(key)) continue;
			if (state.operator === undefined && isFilterValueEmpty(state.value)) {
				continue;
			}
			result.push({
				key,
				value: state.value,
				...(state.operator !== undefined ? { operator: state.operator } : {}),
			});
		}
		return result;
	});
	const hasOwnedCommittedFilters = createMemo(() => {
		if (topConditions().length > 0) return true;
		return props.queryState
			.orFilterGroups()
			.some((group) =>
				group.some((condition) => fieldsByKey().has(condition.key)),
			);
	});
	const rows = createMemo<RowModel[]>(() => {
		const result: RowModel[] = [];
		for (const condition of topConditions()) {
			result.push({
				ref: { source: "top", key: condition.key },
				groupTag: "g:base",
				fieldKey: condition.key,
				operator: condition.operator ?? "=",
				value: condition.value,
			});
		}
		props.queryState.orFilterGroups().forEach((group, groupIndex) => {
			group.forEach((condition, conditionIndex) => {
				if (!fieldsByKey().has(condition.key)) return;
				result.push({
					ref: { source: "or", groupIndex, conditionIndex },
					groupTag: `g:${groupIndex}`,
					fieldKey: condition.key,
					operator: condition.operator ?? "=",
					value: condition.value,
				});
			});
		});
		for (const draft of drafts()) {
			result.push({
				ref: { source: "draft", draftId: draft.draftId },
				groupTag:
					draft.target === "new"
						? `n:${draftNewGroupId(draft)}`
						: singleMode()
							? "g:base"
							: `g:${draft.target}`,
				fieldKey: draft.key,
				operator: draft.operator,
				value: draft.value,
			});
		}

		const positions = new Map(rowOrder().map((id, index) => [id, index]));
		return result
			.map((row, index) => ({
				row,
				position: positions.get(identity(row.ref)) ?? Number.MAX_SAFE_INTEGER,
				index,
			}))
			.sort((a, b) => a.position - b.position || a.index - b.index)
			.map((entry) => entry.row);
	});

	const usedPredicatesByGroup = createMemo(() => {
		const groups = new Map<string, Set<string>>();
		for (const row of rows()) {
			if (!row.fieldKey || !row.operator) continue;
			const predicates = groups.get(row.groupTag) ?? new Set<string>();
			predicates.add(`${row.fieldKey}:${row.operator}`);
			groups.set(row.groupTag, predicates);
		}
		return groups;
	});

	// ----------------------------------
	// Functions
	const rowId = (index: number) => `filter-${panelId}-${index}`;
	const focusRow = (index: number) => {
		requestAnimationFrame(() => {
			document.getElementById(`${rowId(index)}-field`)?.focus();
		});
	};
	const conjunctionLabel = (sameGroup: boolean) =>
		T()(
			sameGroup
				? "filter.section.conjunction.and"
				: "filter.section.conjunction.or",
		).toLowerCase();

	const fieldOptionsForRow = (row: RowModel) => {
		const usedPredicates = usedPredicatesByGroup().get(row.groupTag);
		return props.fields
			.filter((field) => {
				if (field.key === row.fieldKey) return true;
				const operators = field.operators ?? operatorsForFieldType(field.type);
				return operators.some(
					(operator) => !usedPredicates?.has(`${field.key}:${operator}`),
				);
			})
			.map((field) => ({ value: field.key, label: field.label }));
	};
	const canAddRowAfter = (row: RowModel) => {
		const usedPredicates = usedPredicatesByGroup().get(row.groupTag);
		return props.fields.some((field) => {
			const operators = field.operators ?? operatorsForFieldType(field.type);
			return operators.some(
				(operator) => !usedPredicates?.has(`${field.key}:${operator}`),
			);
		});
	};

	const availableFieldForRow = (row: RowModel) => {
		if (!row.fieldKey) return undefined;
		const field = fieldsByKey().get(row.fieldKey);
		if (!field) return undefined;
		const usedPredicates = usedPredicatesByGroup().get(row.groupTag);
		const operators = (
			field.operators ?? operatorsForFieldType(field.type)
		).filter(
			(operator) =>
				operator === row.operator ||
				!usedPredicates?.has(`${field.key}:${operator}`),
		);
		return { ...field, operators };
	};

	const defaultOperator = (
		fieldKey: string,
		groupTag?: string,
	): FilterOperator => {
		const field = fieldsByKey().get(fieldKey);
		if (!field) return "=";
		const operators = field.operators ?? operatorsForFieldType(field.type);
		const usedPredicates = groupTag
			? usedPredicatesByGroup().get(groupTag)
			: undefined;
		return (
			operators.find(
				(operator) => !usedPredicates?.has(`${fieldKey}:${operator}`),
			) ??
			operators[0] ??
			"="
		);
	};

	const replaceIdentity = (oldId: string, newId: string) => {
		setRowOrder((order) => order.map((id) => (id === oldId ? newId : id)));
	};
	const removeIdentity = (removedId: string) => {
		setRowOrder((order) => order.filter((id) => id !== removedId));
	};
	const insertIdentityAfter = (afterId: string | undefined, newId: string) => {
		setRowOrder((order) => {
			const index = afterId === undefined ? -1 : order.indexOf(afterId);
			if (index === -1) return [...order, newId];
			return [...order.slice(0, index + 1), newId, ...order.slice(index + 1)];
		});
	};
	const applyIdentityMap = (map: Map<string, string | null>) => {
		setRowOrder((order) =>
			order.flatMap((id) => {
				if (!map.has(id)) return [id];
				const next = map.get(id);
				return next === null || next === undefined ? [] : [next];
			}),
		);
	};

	const orGroups = (): OrFilterGroups =>
		props.queryState
			.orFilterGroups()
			.map((group) => group.map((c) => ({ ...c })));

	const clearedTopFilters = () => {
		const cleared: Record<string, { value: undefined; operator: undefined }> =
			{};
		for (const condition of topConditions()) {
			cleared[condition.key] = { value: undefined, operator: undefined };
		}
		return cleared;
	};
	const conditionsToFilters = (group: OrFilterCondition[]) => {
		const filters: Record<
			string,
			{ value: FilterValue; operator: string | undefined }
		> = {};
		for (const condition of group) {
			filters[condition.key] = {
				value: condition.value,
				operator: condition.operator,
			};
		}
		return filters;
	};

	const addDraft = (
		target: number | "new",
		afterId?: string,
		newGroupId?: number,
	) => {
		const draftId = nextDraftId++;
		const draft: DraftRow = {
			draftId,
			target,
			value: "",
			...(target === "new" ? { newGroupId: newGroupId ?? draftId } : {}),
		};
		setDrafts((current) => [...current, draft]);
		insertIdentityAfter(afterId, `draft:${draftId}`);
	};

	const removeDraft = (draftId: number) => {
		setDrafts((current) =>
			current.filter((draft) => draft.draftId !== draftId),
		);
	};

	const updateDraft = (draftId: number, patch: Partial<DraftRow>) => {
		setDrafts((current) =>
			current.map((draft) =>
				draft.draftId === draftId ? { ...draft, ...patch } : draft,
			),
		);
	};

	const retargetNewDraftGroup = (
		drafts: DraftRow[],
		sourceDraft: DraftRow,
		groupIndex: number,
	) => {
		if (sourceDraft.target !== "new") return drafts;
		const sourceGroupId = draftNewGroupId(sourceDraft);
		return drafts.map((draft) => {
			if (draft.target !== "new") return draft;
			if (draftNewGroupId(draft) !== sourceGroupId) return draft;
			return { ...draft, target: groupIndex, newGroupId: undefined };
		});
	};

	const applyGroups = (
		nextGroups: OrFilterGroups,
		identityMap: Map<string, string | null>,
	) => {
		if (nextGroups.length <= 1) {
			const survivor = nextGroups[0] ?? [];
			const keys = new Set(survivor.map((condition) => condition.key));
			if (keys.size === survivor.length) {
				survivor.forEach((condition, index) => {
					identityMap.set(`or:0:${index}`, `top:${condition.key}`);
				});
				applyIdentityMap(identityMap);
				props.queryState.setParams({
					filters: {
						...clearedTopFilters(),
						...conditionsToFilters(survivor),
					},
					orFilterGroups: [],
				});
				return;
			}
		}
		applyIdentityMap(identityMap);
		props.queryState.setParams({
			filters: clearedTopFilters(),
			orFilterGroups: nextGroups,
		});
	};

	const removeOrCondition = (groupIndex: number, conditionIndex: number) => {
		const groups = orGroups();
		const group = groups[groupIndex];
		if (!group) return;
		group.splice(conditionIndex, 1);
		const groupRemoved = group.length === 0;
		const nextGroups = groups.filter((g) => g.length > 0);

		const identityMap = new Map<string, string | null>();
		props.queryState.orFilterGroups().forEach((g, gi) => {
			g.forEach((_, ci) => {
				let nextGi = gi;
				let nextCi = ci;
				if (gi === groupIndex && ci === conditionIndex) {
					identityMap.set(`or:${gi}:${ci}`, null);
					return;
				}
				if (groupRemoved && gi > groupIndex) nextGi -= 1;
				if (!groupRemoved && gi === groupIndex && ci > conditionIndex) {
					nextCi -= 1;
				}
				if (nextGi !== gi || nextCi !== ci) {
					identityMap.set(`or:${gi}:${ci}`, `or:${nextGi}:${nextCi}`);
				}
			});
		});

		if (groupRemoved) {
			setDrafts((current) => {
				const removedGroupDraftId = current.find(
					(draft) => draft.target === groupIndex,
				)?.draftId;
				return current.map((draft) => {
					if (typeof draft.target !== "number") return draft;
					if (draft.target === groupIndex) {
						return {
							...draft,
							target: "new",
							...(removedGroupDraftId !== undefined
								? { newGroupId: removedGroupDraftId }
								: {}),
						};
					}
					if (draft.target > groupIndex) {
						return { ...draft, target: draft.target - 1 };
					}
					return draft;
				});
			});
		}
		applyGroups(nextGroups, identityMap);
	};

	const updateOrCondition = (
		groupIndex: number,
		conditionIndex: number,
		patch: { operator?: string; value?: FilterValue },
	) => {
		const groups = orGroups();
		const condition = groups[groupIndex]?.[conditionIndex];
		if (!condition) return;
		if (patch.operator !== undefined) condition.operator = patch.operator;
		if ("value" in patch) condition.value = patch.value;
		props.queryState.setOrFilterGroups(groups);
	};

	const demoteOrRowToDraft = (
		groupIndex: number,
		conditionIndex: number,
		draft: Omit<DraftRow, "draftId">,
	) => {
		const draftId = nextDraftId++;
		replaceIdentity(`or:${groupIndex}:${conditionIndex}`, `draft:${draftId}`);
		setDrafts((current) => [...current, { ...draft, draftId }]);
		removeOrCondition(groupIndex, conditionIndex);
	};

	const promoteWithNewGroup = (
		newCondition: OrFilterCondition,
		committedDraft: DraftRow,
	) => {
		const identityMap = new Map<string, string | null>();
		const group0: OrFilterCondition[] = [];
		const demotedDrafts: DraftRow[] = [];

		for (const condition of topConditions()) {
			if (isFilterValueEmpty(condition.value)) {
				const draftId = nextDraftId++;
				demotedDrafts.push({
					draftId,
					target: 0,
					key: condition.key,
					operator: condition.operator as FilterOperator | undefined,
					value: "",
				});
				identityMap.set(`top:${condition.key}`, `draft:${draftId}`);
				continue;
			}
			identityMap.set(`top:${condition.key}`, `or:0:${group0.length}`);
			group0.push(condition);
		}
		const newGroupIndex = group0.length > 0 ? 1 : 0;
		identityMap.set(`draft:${committedDraft.draftId}`, `or:${newGroupIndex}:0`);

		applyIdentityMap(identityMap);
		setDrafts((current) => [
			...retargetNewDraftGroup(
				current.filter((draft) => draft.draftId !== committedDraft.draftId),
				committedDraft,
				newGroupIndex,
			),
			...demotedDrafts,
		]);
		if (group0.length > 0) {
			props.queryState.setParams({
				filters: clearedTopFilters(),
				orFilterGroups: [group0, [newCondition]],
			});
		} else {
			props.queryState.setParams({
				filters: {
					...clearedTopFilters(),
					...conditionsToFilters([newCondition]),
				},
				orFilterGroups: [],
			});
			replaceIdentity("or:0:0", `top:${newCondition.key}`);
		}
	};

	const handleFieldChange = (row: RowModel, nextKey: string) => {
		const operator = defaultOperator(nextKey, row.groupTag);
		const defaultValue = fieldsByKey().get(nextKey)?.defaultValue;
		if (row.ref.source === "draft") {
			updateDraft(row.ref.draftId, { key: nextKey, operator, value: "" });
			if (defaultValue !== undefined) {
				flush();
				commitDraftValue(row.ref.draftId, defaultValue);
			}
			return;
		}
		if (row.ref.source === "top") {
			const oldKey = row.ref.key;
			props.queryState.setParams({
				filters: {
					[oldKey]: { value: undefined, operator: undefined },
					[nextKey]: { value: defaultValue, operator },
				},
			});
			replaceIdentity(`top:${oldKey}`, `top:${nextKey}`);
			return;
		}
		demoteOrRowToDraft(row.ref.groupIndex, row.ref.conditionIndex, {
			target: row.ref.groupIndex,
			key: nextKey,
			operator,
			value: defaultValue ?? "",
		});
	};

	const handleOperatorChange = (row: RowModel, operator: FilterOperator) => {
		if (row.ref.source === "draft") {
			updateDraft(row.ref.draftId, { operator });
			return;
		}
		if (row.ref.source === "top") {
			props.queryState.setFilter(row.ref.key, { value: row.value, operator });
			return;
		}
		updateOrCondition(row.ref.groupIndex, row.ref.conditionIndex, { operator });
	};

	const commitDraftValue = (draftId: number, value: FilterValue) => {
		const draft = drafts().find((d) => d.draftId === draftId);
		if (!draft?.key) return;
		if (isFilterValueEmpty(value)) {
			updateDraft(draftId, { value });
			return;
		}
		const condition: OrFilterCondition = {
			key: draft.key,
			value,
			operator: draft.operator ?? defaultOperator(draft.key),
		};

		if (singleMode()) {
			if (draft.target === "new" && topConditions().length > 0) {
				promoteWithNewGroup(condition, draft);
				return;
			}
			if (topConditions().some((existing) => existing.key === condition.key)) {
				const group = [...topConditions(), condition];
				const identityMap = new Map<string, string | null>();
				topConditions().forEach((existing, index) => {
					identityMap.set(`top:${existing.key}`, `or:0:${index}`);
				});
				identityMap.set(`draft:${draftId}`, `or:0:${group.length - 1}`);
				applyIdentityMap(identityMap);
				setDrafts((current) =>
					current.filter((draft) => draft.draftId !== draftId),
				);
				props.queryState.setParams({
					filters: clearedTopFilters(),
					orFilterGroups: [group],
				});
				return;
			}
			props.queryState.setFilter(condition.key, {
				value: condition.value,
				operator: condition.operator,
			});
			replaceIdentity(`draft:${draftId}`, `top:${condition.key}`);
			removeDraft(draftId);
			return;
		}

		const groups = orGroups();
		if (draft.target === "new" || draft.target >= groups.length) {
			props.queryState.setOrFilterGroups([...groups, [condition]]);
			replaceIdentity(`draft:${draftId}`, `or:${groups.length}:0`);
			setDrafts((current) =>
				retargetNewDraftGroup(
					current.filter((draft) => draft.draftId !== draftId),
					draft,
					groups.length,
				),
			);
		} else {
			const group = groups[draft.target];
			if (!group) return;
			group.push(condition);
			props.queryState.setOrFilterGroups(groups);
			replaceIdentity(
				`draft:${draftId}`,
				`or:${draft.target}:${group.length - 1}`,
			);
			removeDraft(draftId);
		}
	};

	const handleValueCommit = (row: RowModel, value: FilterValue) => {
		if (row.ref.source === "draft") {
			commitDraftValue(row.ref.draftId, value);
			return;
		}
		if (row.ref.source === "top") {
			props.queryState.setFilter(row.ref.key, {
				value,
				operator: row.operator,
			});
			return;
		}
		if (isFilterValueEmpty(value)) {
			demoteOrRowToDraft(row.ref.groupIndex, row.ref.conditionIndex, {
				target: row.ref.groupIndex,
				key: row.fieldKey,
				operator: (row.operator ?? "=") as FilterOperator,
				value,
			});
			return;
		}
		updateOrCondition(row.ref.groupIndex, row.ref.conditionIndex, { value });
	};

	const handleRemove = (row: RowModel, index: number) => {
		const remaining = rows().length - 1;
		if (row.ref.source === "draft") {
			removeDraft(row.ref.draftId);
			removeIdentity(identity(row.ref));
		} else if (row.ref.source === "top") {
			props.queryState.clearFilter(row.ref.key);
			removeIdentity(identity(row.ref));
		} else {
			removeOrCondition(row.ref.groupIndex, row.ref.conditionIndex);
		}
		if (remaining === 0) {
			focusFilterToggle(props.queryState);
			props.onOpenChange(false);
		} else {
			focusRow(Math.min(index, remaining - 1));
		}
	};
	const isPresetActive = (preset: FilterPreset) => {
		return isFilterPresetActive({
			currentFilters: props.queryState.filterStates(),
			orFilterGroups: props.queryState.orFilterGroups(),
			hasDraftRows: drafts().length > 0,
			preset,
		});
	};
	const applyPreset = (preset: FilterPreset) => {
		const active = isPresetActive(preset);
		setDrafts([]);
		setRowOrder([]);
		if (!active) {
			props.queryState.replaceFilters(preset.filters);
			return;
		}
		if (props.queryState.filtersAreDefault()) props.queryState.clearFilters();
		else props.queryState.resetFilters();
	};

	const addTargetForRow = (row: RowModel): number | "new" => {
		if (row.ref.source === "top") return 0;
		if (row.ref.source === "or") return row.ref.groupIndex;
		if (row.ref.source === "draft") {
			const draftId = row.ref.draftId;
			const draft = drafts().find((draft) => draft.draftId === draftId);
			return draft?.target ?? 0;
		}
		return 0;
	};

	const handleAddRow = (row: RowModel, index: number) => {
		const target = addTargetForRow(row);
		let newGroupId: number | undefined;
		if (row.ref.source === "draft") {
			const draftId = row.ref.draftId;
			const draft = drafts().find((draft) => draft.draftId === draftId);
			if (draft?.target === "new") newGroupId = draftNewGroupId(draft);
		}
		addDraft(target, identity(row.ref), newGroupId);
		focusRow(index + 1);
	};

	// ----------------------------------
	// Effects
	createEffect(
		() => !props.queryState.filtersAreDefault() && hasOwnedCommittedFilters(),
		(active, wasActive) => {
			if (!active && wasActive && untrack(rows).length === 0) {
				untrack(() => props.onOpenChange(false));
			}
		},
	);
	createEffect(
		() => props.open,
		(open) => {
			if (open && untrack(rows).length === 0) addDraft(0);
			if (!open) setDrafts([]);
		},
	);
	createEffect(topConditions, (conditions) => {
		const draft = untrack(drafts).find(
			(row) => row.target === 0 && row.key === undefined,
		);
		if (!draft) return;
		const order = untrack(rowOrder);
		const incoming = conditions.find(
			({ key }) => !order.includes(`top:${key}`),
		);
		if (!incoming) return;
		replaceIdentity(`draft:${draft.draftId}`, `top:${incoming.key}`);
		removeDraft(draft.draftId);
	});
	createEffect(
		(): OrFilterGroups | undefined => {
			if (!props.queryState.ready()) return undefined;
			const groups = props.queryState.orFilterGroups();
			if (groups.length === 0) return undefined;
			const top = topConditions();

			if (top.length > 0) {
				const nonEmptyTop = top.filter(
					(condition) => !isFilterValueEmpty(condition.value),
				);
				return groups.map((group) => {
					const groupKeys = new Set(group.map((condition) => condition.key));
					return [
						...nonEmptyTop.filter((condition) => !groupKeys.has(condition.key)),
						...group,
					];
				});
			}
			if (groups.length === 1) {
				return groups.map((group) =>
					group.map((condition) => ({ ...condition })),
				);
			}
			return undefined;
		},
		(groups) => {
			if (groups) applyGroups(groups, new Map());
		},
	);
	createEffect(
		() => {
			const ids = rows().map((row) => identity(row.ref));
			const current = rowOrder();
			const idSet = new Set(ids);
			const kept = current.filter((id) => idSet.has(id));
			const keptSet = new Set(kept);
			const next = [...kept, ...ids.filter((id) => !keptSet.has(id))];
			return next.join(" ") !== current.join(" ") ? next : undefined;
		},
		(next) => {
			if (next) setRowOrder(next);
		},
	);

	// ----------------------------------
	// Render
	return (
		<Show when={props.open}>
			<div
				data-filter-panel
				class={classNames(
					"p-4",
					props.embedded
						? "mb-4 rounded-md border border-border bg-card"
						: [
								"border-t border-line bg-card",
								toolbarPadding[props.padding ?? "md"],
							],
					props.class,
				)}
			>
				<Show when={hasPresets()}>
					<h2 class="mb-2 text-sm font-medium text-title">
						{T()("filter.section.presets")}
					</h2>
					<div class="mb-4 border-b border-border pb-4">
						<div class="scroll-fade-x hide-scrollbar -mx-4 -my-1 flex gap-2 overflow-x-auto px-4 py-1">
							<For each={props.presets}>
								{(preset) => {
									const active = () => isPresetActive(preset);

									return (
										<Button
											variant="outline"
											size="md"
											type="button"
											aria-pressed={active() ? "true" : "false"}
											class="shrink-0"
											onClick={() => applyPreset(preset)}
										>
											<span>{preset.label}</span>
											<Show when={preset.loading || preset.count !== undefined}>
												<span class="tabular-nums text-muted">
													{preset.loading ? (
														<span class="skeleton inline-block h-3 w-4" />
													) : (
														preset.count
													)}
												</span>
											</Show>
										</Button>
									);
								}}
							</For>
						</div>
					</div>
				</Show>
				<h2 class="mb-3 text-sm font-medium text-title">{title()}</h2>
				<div class="@container/filters w-full flex flex-col gap-2.5">
					<For keyed={false} each={rows()}>
						{(row, index) => (
							<>
								<Show when={index > 0}>
									<span class="text-xs font-medium text-muted">
										{conjunctionLabel(
											row().groupTag === rows()[index - 1]?.groupTag,
										)}
									</span>
								</Show>
								<FilterRow
									id={rowId(index)}
									field={availableFieldForRow(row())}
									operator={row().operator as FilterOperator | undefined}
									value={row().value}
									fieldOptions={fieldOptionsForRow(row())}
									onFieldChange={(key) => handleFieldChange(row(), key)}
									onOperatorChange={(operator) =>
										handleOperatorChange(row(), operator)
									}
									onValueCommit={(value) => handleValueCommit(row(), value)}
									onAddRow={() => handleAddRow(row(), index)}
									canAddRow={canAddRowAfter(row())}
									addRowDisabledReason={T()(
										"filter.section.add.row.unavailable",
									)}
									onRemove={() => handleRemove(row(), index)}
								/>
							</>
						)}
					</For>
				</div>
				<div class="mt-4 flex w-full flex-wrap items-center gap-2">
					<Button
						variant="outline"
						size="md"
						type="button"
						tooltip={T()("filter.section.add.group")}
						onClick={() => {
							const index = rows().length;
							addDraft("new");
							focusRow(index);
						}}
					>
						<TbOutlinePlus size={12} />
						<span>{T()("filter.section.add.group.label")}</span>
					</Button>
					<span class="h-px flex-1 bg-border" aria-hidden="true" />
					<Show when={props.onReset}>
						<Button
							size="md"
							variant="ghost"
							type="button"
							onClick={() => {
								focusFilterToggle(props.queryState);
								props.onReset?.();
							}}
						>
							{T()("actions.reset.filters")}
						</Button>
					</Show>
				</div>
			</div>
		</Show>
	);
};

export default FilterPanel;
