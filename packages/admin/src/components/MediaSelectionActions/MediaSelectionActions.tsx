import { type Component, createMemo, Show } from "solid-js";
import SelectionBar, {
	type SelectionBarAction,
} from "@/components/SelectionBar/SelectionBar";
import T from "@/translations";

interface FileAction {
	count: number;
	onSelect: () => void;
}

/** Shows available selection actions for media and folders. */
export const MediaSelectionActions: Component<{
	count: number;
	actions: {
		clear: () => void;
		restore?: () => void;
		delete?: () => void;
		deletePermanently?: () => void;
		/** Adds the selected media to the agent's chat box. */
		addToChat?: FileAction;
		/** Exports the selected media. */
		export?: FileAction;
	};
}> = (props) => {
	// ----------------------------------------
	// Memos
	const actions = createMemo(() => {
		const items: SelectionBarAction[] = [];
		const fileLabel = (label: string, count: number) =>
			count === props.count
				? label
				: T()("media.selection.action", { label, count });
		const {
			restore,
			delete: remove,
			deletePermanently,
			addToChat,
			export: exportMedia,
		} = props.actions;
		if (restore) {
			items.push({
				label: T()("common.restore"),
				icon: "restore",
				variant: "primary",
				onSelect: restore,
			});
		}
		if (remove) {
			items.push({
				label: T()("common.delete"),
				icon: "trash",
				variant: "danger",
				onSelect: remove,
			});
		}
		if (deletePermanently) {
			items.push({
				label: T()("actions.delete.permanently"),
				icon: "trash",
				variant: "danger",
				onSelect: deletePermanently,
			});
		}
		if (exportMedia) {
			items.push({
				label: fileLabel(T()("common.export"), exportMedia.count),
				icon: "export",
				onSelect: exportMedia.onSelect,
			});
		}
		if (addToChat) {
			items.push({
				label: fileLabel(T()("agent.attach"), addToChat.count),
				icon: "chat",
				onSelect: addToChat.onSelect,
			});
		}
		return items;
	});

	// ----------------------------------------
	// Render
	return (
		<Show when={props.count > 0}>
			<SelectionBar
				count={props.count}
				actions={actions()}
				onClear={() => props.actions.clear()}
			/>
		</Show>
	);
};
