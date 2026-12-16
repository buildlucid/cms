import type { JSX } from "@solidjs/web";
import {
	type Component,
	children,
	createEffect,
	onCleanup,
	Show,
	useContext,
} from "solid-js";
import { FormLabel } from "@/components/FormLabel/FormLabel";
import { FieldContext } from "../FieldContext";

export interface FieldLabelProps {
	start?: JSX.Element;
	/** Extra help shown with the field description. */
	tooltip?: string;
	end?: JSX.Element;
	class?: string;
	/** Defaults to the label of the field passed to Field.Root. */
	children?: JSX.Element;
}

/**
 * The field's label, with the built-in input's markers when a field slot replaces it, and the
 * field's description as a tooltip.
 */
export const FieldLabel: Component<FieldLabelProps> = (props) => {
	// ----------------------------------------
	// State & Hooks
	const { id, required, focused, field, markers, description, setLabeled } =
		useContext(FieldContext);

	const label = children(() => props.children ?? field()?.label);
	const end = children(() => props.end);
	const visible = () =>
		label() !== undefined || end() !== undefined || props.tooltip !== undefined;

	// ----------------------------------------
	// Effects
	createEffect(visible, (shown) => {
		setLabeled(shown);
	});
	onCleanup(() => setLabeled(false));

	// ----------------------------------------
	// Render
	return (
		<Show when={visible()}>
			<FormLabel
				id={id()}
				label={label()}
				focused={focused()}
				required={required()}
				theme="basic"
				markers={markers() !== undefined}
				localized={markers()?.localized}
				altLocaleError={markers()?.altLocaleError}
				fieldColumnIsMissing={markers()?.fieldColumnIsMissing}
				startSlot={props.start}
				rightSlot={end()}
				description={description()}
				tooltip={props.tooltip}
				class={props.class}
			/>
		</Show>
	);
};
