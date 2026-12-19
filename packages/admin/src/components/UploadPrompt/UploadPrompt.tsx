import { TbOutlineUpload } from "solid-icons/tb";
import type { Component } from "solid-js";
import Button from "@/components/Button/Button";
import T from "@/translations";

/** The picker is always available. Mention drag and drop on devices with a mouse. */
const UploadPrompt: Component<{
	multiple?: boolean;
	disabled?: boolean;
	onChoose: () => void;
}> = (props) => {
	// ----------------------------------------
	// Render
	return (
		<div class="flex flex-col items-center gap-2 text-center">
			<Button
				size="sm"
				variant="outline"
				data-dialog-focus
				disabled={props.disabled}
				onClick={props.onChoose}
			>
				<TbOutlineUpload size={14} aria-hidden="true" />
				{props.multiple ? T()("media.files.choose") : T()("media.file.choose")}
			</Button>
			<p class="text-ui text-muted pointer-coarse:hidden">
				{props.multiple
					? T()("media.upload.bulk.drop.title")
					: T()("media.upload.drop.or")}
			</p>
		</div>
	);
};
export default UploadPrompt;
