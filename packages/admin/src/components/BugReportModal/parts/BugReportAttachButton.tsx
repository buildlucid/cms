import { TbOutlinePhotoPlus } from "solid-icons/tb";
import type { Component } from "solid-js";
import ToolbarButton from "@/components/RichText/parts/ToolbarButton";
import T from "@/translations";

const BugReportAttachButton: Component<{
	disabled: boolean;
	onAdd: (_files: File[]) => void;
}> = (props) => {
	// ----------------------------------------
	// State & Hooks
	let fileInput: HTMLInputElement | undefined;

	// ----------------------------------------
	// Render
	return (
		<>
			<input
				ref={fileInput}
				type="file"
				accept="image/*"
				multiple
				class="hidden"
				tabindex={-1}
				aria-hidden="true"
				onChange={(event) => {
					props.onAdd(Array.from(event.currentTarget.files ?? []));
					event.currentTarget.value = "";
				}}
			/>
			<div class="ms-auto">
				<ToolbarButton
					title={T()("bug.report.images.add")}
					disabled={props.disabled}
					onClick={() => fileInput?.click()}
				>
					<TbOutlinePhotoPlus size={14} />
				</ToolbarButton>
			</div>
		</>
	);
};

export default BugReportAttachButton;
