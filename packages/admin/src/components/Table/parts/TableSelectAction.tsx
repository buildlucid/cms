import type { JSX } from "@solidjs/web";
import { createMemo, createSignal, Show } from "solid-js";
import Modal from "@/components/Modal/Modal";
import SelectionBar, {
	type SelectionBarAction,
} from "@/components/SelectionBar/SelectionBar";
import type { TableSelectActionItem } from "@/components/Table/selection";
import type {
	TableRowId,
	TableSelection,
} from "@/hooks/useTableSelection/useTableSelection";
import {
	handleSiteErrors,
	LucidError,
	validateSetError,
} from "@/utils/error-handling";

const TableSelectAction = <TRow extends { id: TableRowId }>(props: {
	selection: TableSelection<TRow>;
	actions: TableSelectActionItem<TRow>[];
}): JSX.Element => {
	// ----------------------------------------
	// State
	const [pending, setPending] = createSignal<TableSelectActionItem<TRow>>();
	const [running, setRunning] = createSignal(false);
	const [error, setError] = createSignal<string>();

	// ----------------------------------------
	// Handlers
	const run = async (action: TableSelectActionItem<TRow>) => {
		if (running()) return;
		setError(undefined);
		setRunning(true);
		try {
			const rows = props.selection.rows();
			await action.onClick(rows);
			if (!action.keepSelection) props.selection.set(rows, false);
			setPending(undefined);
		} catch (cause) {
			const failure = validateSetError(cause);
			if (action.confirm) {
				setError(failure.message);
			} else if (!(cause instanceof LucidError && cause.toasted)) {
				handleSiteErrors(failure);
			}
		} finally {
			setRunning(false);
		}
	};

	// ----------------------------------------
	// Memos
	const items = createMemo<SelectionBarAction[]>(() =>
		props.actions.map((action) => ({
			label: action.label,
			icon: action.icon,
			variant: action.variant,
			onSelect: () => {
				if (action.confirm) setPending(action);
				else void run(action);
			},
		})),
	);

	// ----------------------------------------
	// Render
	return (
		<>
			<Show when={props.selection.count() > 0}>
				<SelectionBar
					count={props.selection.count()}
					actions={items()}
					loading={running()}
					onClear={() => props.selection.clear()}
				/>
			</Show>
			<Modal.Confirm
				open={pending() !== undefined}
				onOpenChange={(open) => {
					if (open || running()) return;
					setPending(undefined);
					setError(undefined);
				}}
				title={pending()?.confirm?.title ?? ""}
				description={pending()?.confirm?.description}
				confirmLabel={pending()?.label}
				confirmVariant={pending()?.confirm?.confirmVariant ?? "primary"}
				loading={running()}
				error={error()}
				onConfirm={() => {
					const action = pending();
					if (action) void run(action);
				}}
			/>
		</>
	);
};

export default TableSelectAction;
