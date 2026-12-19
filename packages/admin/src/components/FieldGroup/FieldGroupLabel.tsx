import { type Component, Show } from "solid-js";

interface FieldGroupLabelProps {
	id: string;
	label: string;
	description: string;
}

export const FieldGroupLabel: Component<FieldGroupLabelProps> = (props) => {
	// ----------------------------------------
	// Render
	return (
		<span class="min-w-0 wrap-anywhere">
			<Show when={props.label}>
				<span
					id={`${props.id}-label`}
					data-preview-focus-label
					class="block text-sm font-medium text-subtitle"
				>
					{props.label}
				</span>
			</Show>
			<Show when={props.description}>
				<span
					id={`${props.id}-description`}
					class="block text-sm text-muted not-first:mt-0.5"
				>
					{props.description}
				</span>
			</Show>
		</span>
	);
};
