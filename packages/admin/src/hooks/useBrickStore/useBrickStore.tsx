import {
	type Accessor,
	createContext,
	createMemo,
	type ParentComponent,
	useContext,
} from "solid-js";
import brickStore, {
	type BrickData,
	type createBrickStore,
} from "@/store/brickStore/brickStore";
import brickHelpers from "@/utils/brick-helpers";

type BrickStore = ReturnType<typeof createBrickStore>;
const BrickStoreContext = createContext<{
	store: BrickStore;
	match?: (
		brick: BrickData,
	) => { store: BrickStore; index: number } | undefined;
}>({ store: brickStore });

/** Provides isolated content in the comparison pane. Matching rows share only the editor's expansion state. */
export const ComparisonBrickStoreProvider: ParentComponent<{
	store: BrickStore;
}> = (props) => {
	// ----------------------------------------
	// State & Hooks
	const editor = useBrickStore();

	// ----------------------------------------
	// Memos
	const indices = createMemo(
		() =>
			new Map(
				editor.get.bricks.map((brick, index) => [
					brickHelpers.getBrickSyncKey(brick),
					index,
				]),
			),
	);
	const match = (brick: BrickData) => {
		const index = indices().get(brickHelpers.getBrickSyncKey(brick));
		if (index === undefined) {
			return undefined;
		}
		return { store: editor, index };
	};

	// ----------------------------------------
	// Render
	return (
		<BrickStoreContext value={{ store: props.store, match }}>
			{props.children}
		</BrickStoreContext>
	);
};

/** The brick store for the current pane. Outside a provider this is the editable document's store. */
export const useBrickStore = () => useContext(BrickStoreContext).store;

/** An unmatched brick can still be expanded independently in either pane. */
export const useBrickDisclosure = (index: Accessor<number>) => {
	const { store, match } = useContext(BrickStoreContext);
	const target = createMemo(() => {
		const local = index();
		const brick = store.get.bricks[local];
		return (brick && match?.(brick)) ?? { store, index: local };
	});
	return {
		open: () => {
			const { store, index } = target();
			return store.get.bricks[index]?.open === true;
		},
		toggle: () => {
			const { store, index } = target();
			if (index >= 0) store.get.toggleBrickOpen(index);
		},
	};
};
