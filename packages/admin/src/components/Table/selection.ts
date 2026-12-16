import type { ActionIconName } from "@/components/ActionIcon/ActionIcon";
import type { ButtonVariant } from "@/components/Button/Button";
import type {
	TableRowId,
	TableSelection,
} from "@/hooks/useTableSelection/useTableSelection";
import T from "@/translations";

export interface TableSelectActionItem<TRow> {
	label: string;
	/** Shown beside it in the actions menu. */
	icon: ActionIconName;
	/** Destructive actions move to the end of the selection bar. */
	variant?: ButtonVariant;
	confirm?: {
		title: string;
		description?: string;
		/** @default "primary" */
		confirmVariant?: ButtonVariant;
	};
	/** Preserves selection for actions such as cancelable modals. */
	keepSelection?: boolean;
	/** Receives the selected rows, including ones on other pages. */
	onClick: (_rows: TRow[]) => Promise<void>;
}

export interface TableSelectionProps<TRow extends { id: TableRowId }> {
	/** Turns on row checkboxes when an action can take the selected rows. Requires `data`. */
	selection?: TableSelection<TRow>;
	/** Set to false to turn selection off, eg. while reordering. */
	selectable?: boolean;
	selectActions?: TableSelectActionItem<TRow>[];
	/** Shows a restore action for selected rows. Requires `onRestoreRows`. */
	allowRestore?: boolean;
	/** Shows a delete action for selected rows. Requires `onDeleteRows`. */
	allowDelete?: boolean;
	/** Shows a permanent delete action for selected rows. Requires `onDeletePermanentlyRows`. */
	allowDeletePermanently?: boolean;
	/** Receives the selected rows, including ones on other pages. */
	onDeleteRows?: (_rows: TRow[]) => Promise<void>;
	onRestoreRows?: (_rows: TRow[]) => Promise<void>;
	onDeletePermanentlyRows?: (_rows: TRow[]) => Promise<void>;
}

/** Built-in actions share the same confirmation and retry path as custom actions. */
export const tableSelectionActions = <TRow extends { id: TableRowId }>(
	props: TableSelectionProps<TRow>,
) => {
	const actions: TableSelectActionItem<TRow>[] = [];
	const count = props.selection?.count() ?? 0;
	if (props.allowRestore && props.onRestoreRows) {
		actions.push({
			label: T()("common.restore"),
			icon: "restore",
			confirm: {
				title: T()("modals.common.restore.items.title"),
				description: T()("modals.common.restore.items.description", { count }),
			},
			onClick: props.onRestoreRows,
		});
	}
	if (props.allowDelete && props.onDeleteRows) {
		actions.push({
			label: T()("common.delete"),
			icon: "trash",
			variant: "danger",
			confirm: {
				title: T()("modals.common.delete.items.title"),
				description: T()("modals.common.delete.items.description", { count }),
				confirmVariant: "danger",
			},
			onClick: props.onDeleteRows,
		});
	}
	if (props.allowDeletePermanently && props.onDeletePermanentlyRows) {
		actions.push({
			label: T()("actions.delete.permanently"),
			icon: "trash",
			variant: "danger",
			confirm: {
				title: T()("modals.common.delete.items.permanently.title"),
				description: T()("modals.common.delete.items.permanently.description", {
					count,
				}),
				confirmVariant: "danger",
			},
			onClick: props.onDeletePermanentlyRows,
		});
	}
	return actions.concat(props.selectActions ?? []);
};
