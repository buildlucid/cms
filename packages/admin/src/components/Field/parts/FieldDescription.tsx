import {
	type Component,
	createEffect,
	onCleanup,
	Show,
	useContext,
} from "solid-js";
import ExpandableText from "@/components/ExpandableText/ExpandableText";
import { FieldContext } from "../FieldContext";

export interface FieldDescriptionProps {
	class?: string;
	/** Defaults to the description of the field passed to Field.Root. */
	children?: string;
}

/**
 * Help text for the field, linked to the control for screen readers. `Field.Label` shows it as a
 * tooltip, and it only shows beneath the control when there's no label. Renders nothing without text.
 */
export const FieldDescription: Component<FieldDescriptionProps> = (props) => {
	// ----------------------------------------
	// State & Hooks
	const { id, field, setDescription, labeled } = useContext(FieldContext);

	// ----------------------------------------
	// Derived State
	const text = () => props.children ?? field()?.description;

	// ----------------------------------------
	// Effects
	createEffect(
		() => text() || undefined,
		(description) => {
			setDescription(description);
		},
	);
	onCleanup(() => setDescription(undefined));

	// ----------------------------------------
	// Render
	return (
		<Show when={text()}>
			{(text) => (
				<Show
					when={labeled()}
					fallback={
						<div class={props.class ?? "mt-2 text-muted"}>
							<ExpandableText id={`${id()}-description`} text={text()} />
						</div>
					}
				>
					<span id={`${id()}-description`} class="sr-only">
						{text()}
					</span>
				</Show>
			)}
		</Show>
	);
};
