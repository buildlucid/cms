import { dynamic } from "@solidjs/web";
import type { MediaGenerationType } from "@types";
import type { IconProps } from "solid-icons";
import { TbOutlinePhoto, TbOutlineVolume } from "solid-icons/tb";
import type { Component } from "solid-js";

const typeIcons = {
	image: TbOutlinePhoto,
	audio: TbOutlineVolume,
} satisfies Record<MediaGenerationType, Component<IconProps>>;

/** A media type with its icon, for the type select's value and options. */
const TypeOption: Component<{
	type: MediaGenerationType;
	label: string;
}> = (props) => {
	// -----------------------------
	// Memos
	const Icon = dynamic(() => typeIcons[props.type]);

	// -----------------------------
	// Render
	return (
		<span class="flex min-w-0 items-center gap-2">
			<Icon size={14} class="shrink-0 text-icon" aria-hidden="true" />
			<span class="truncate">{props.label}</span>
		</span>
	);
};

export default TypeOption;
