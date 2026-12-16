import { createSignal } from "solid-js";

export interface ReferenceSelectionProps<Ref> {
	multiple?: boolean;
	maxItems?: number;
	selected?: number[];
	selectedRefs?: Ref[];
}

export interface ReferenceSelectionResult<Ref> {
	value: number[];
	refs: Ref[];
}

/** Keep the stored IDs in pick order, including IDs whose previews haven't loaded. */
export const useReferenceSelection = <
	Item extends { id: number },
	Ref extends { id: number },
>(
	props: ReferenceSelectionProps<Ref>,
	toRef: (item: Item) => Ref,
) => {
	// ----------------------------------------
	// State
	const [selected, setSelected] = createSignal<
		ReadonlyMap<number, Ref | undefined>
	>(() => {
		const refs = new Map(props.selectedRefs?.map((ref) => [ref.id, ref]));
		return props.selected
			? new Map(props.selected.map((id) => [id, refs.get(id)]))
			: refs;
	});

	// ----------------------------------------
	// Functions
	const limit = () => (props.multiple ? props.maxItems : undefined);
	const count = () => selected().size;
	const isSelected = (item: Item) => selected().has(item.id);
	const disabled = (item: Item) => {
		const max = limit();
		return max !== undefined && count() >= max && !isSelected(item);
	};
	const set = (items: readonly Item[], checked: boolean) => {
		const max = limit();
		setSelected((previous) => {
			const next = new Map(previous);
			for (const item of items) {
				if (!checked) {
					next.delete(item.id);
					continue;
				}
				if (next.has(item.id)) continue;
				if (max !== undefined && next.size >= max) break;
				if (!props.multiple) next.clear();
				next.set(item.id, toRef(item));
			}
			return next;
		});
	};
	const toggle = (item: Item) => set([item], !isSelected(item));
	const capture = () => {
		const previous = selected();
		return () => setSelected(previous);
	};
	const result = (): ReferenceSelectionResult<Ref> => ({
		value: Array.from(selected().keys()),
		refs: Array.from(selected().values()).filter((ref) => ref !== undefined),
	});

	return { count, limit, isSelected, disabled, set, toggle, capture, result };
};
