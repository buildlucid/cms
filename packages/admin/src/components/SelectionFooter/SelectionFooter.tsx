import type { Component } from "solid-js";
import Button from "@/components/Button/Button";
import Drawer from "@/components/Drawer/Drawer";
import T from "@/translations";

/** An empty selection can clear a previous value. An untouched empty picker has nothing to apply. */
const SelectionFooter: Component<{
	count: number;
	max?: number;
	allowClear?: boolean;
	confirmLabel?: string;
	onConfirm: () => void;
	onClose: () => void;
}> = (props) => {
	// ----------------------------------------
	// Render
	return (
		<Drawer.Footer class="-mx-4 md:-mx-6">
			<p
				role="status"
				class="min-w-0 flex-1 text-ui tabular-nums text-subtitle"
			>
				{props.max !== undefined
					? T()("common.selected.limit", { count: props.count, max: props.max })
					: T()("common.selected.count", { count: props.count })}
			</p>
			<Drawer.Actions>
				<Button
					type="button"
					variant="outline"
					size="md"
					onClick={props.onClose}
				>
					{T()("common.cancel")}
				</Button>
				<Button
					type="button"
					variant="primary"
					size="md"
					onClick={props.onConfirm}
					disabled={
						(!props.allowClear && props.count === 0) ||
						(props.max !== undefined && props.count > props.max)
					}
				>
					{props.allowClear && props.count === 0
						? T()("common.clear")
						: (props.confirmLabel ?? T()("common.select"))}
				</Button>
			</Drawer.Actions>
		</Drawer.Footer>
	);
};

export default SelectionFooter;
