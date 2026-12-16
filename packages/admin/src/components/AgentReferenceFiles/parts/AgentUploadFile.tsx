import { TbOutlineAlertTriangle } from "solid-icons/tb";
import { type Component, Show } from "solid-js";
import AgentReferenceRemoveButton from "@/components/AgentReferenceRemoveButton/AgentReferenceRemoveButton";
import ProgressBar from "@/components/ProgressBar/ProgressBar";
import T from "@/translations";
import type { AgentUpload } from "@/utils/agent-references";

const AgentUploadFile: Component<{
	upload: AgentUpload;
	onRemove: () => void;
}> = (props) => {
	// ----------------------------------------
	// Render
	return (
		<div
			class={[
				"group agent-attachment",
				{
					"border-border": props.upload.error === undefined,
					"border-danger-low-border": props.upload.error !== undefined,
				},
			]}
			title={props.upload.error ?? props.upload.name}
		>
			<div class="flex h-14 items-center justify-center rounded-md bg-input px-3 short:h-7 short:w-10 short:shrink-0 short:px-1">
				<Show
					when={props.upload.error === undefined}
					fallback={
						<span
							class="text-danger"
							role="img"
							aria-label={props.upload.error}
						>
							<TbOutlineAlertTriangle size={14} />
						</span>
					}
				>
					<ProgressBar
						size="sm"
						class="w-full"
						aria-label={T()("agent.uploads.progress", {
							name: props.upload.name,
						})}
						value={
							props.upload.progress === null
								? null
								: Math.round(props.upload.progress)
						}
					/>
				</Show>
			</div>
			<span class="block truncate px-0.5 pt-1 text-2xs text-title short:grow short:pt-0">
				{props.upload.name}
			</span>
			<AgentReferenceRemoveButton
				label={T()(
					props.upload.error === undefined
						? "agent.uploads.cancel"
						: "agent.uploads.dismiss",
					{ name: props.upload.name },
				)}
				class="start-1.5 top-1.5 short:static short:shrink-0"
				onRemove={props.onRemove}
			/>
		</div>
	);
};

export default AgentUploadFile;
