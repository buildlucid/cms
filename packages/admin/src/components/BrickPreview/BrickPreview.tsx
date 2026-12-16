import { Image } from "@kobalte/core/image";
import { TbOutlinePhoto } from "solid-icons/tb";
import type { Component } from "solid-js";

const BrickPreview: Component<{ image?: string }> = (props) => {
	// ----------------------------------------
	// Render
	return (
		<Image
			aria-hidden="true"
			class="mb-2.5 block aspect-[5/2] w-full overflow-hidden rounded-md bg-input"
		>
			<Image.Img
				src={props.image}
				alt=""
				loading="lazy"
				class="size-full object-cover object-top"
			/>
			<Image.Fallback class="dotted-background flex size-full items-center justify-center text-muted">
				<TbOutlinePhoto size={20} />
			</Image.Fallback>
		</Image>
	);
};

export default BrickPreview;
