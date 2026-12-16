import type { Media } from "@types";
import {
	TbOutlineDots,
	TbOutlineDownload,
	TbOutlineLink,
} from "solid-icons/tb";
import { type Component, createMemo, Show } from "solid-js";
import { copyValue } from "@/components/Copy/copyValue";
import Menu from "@/components/Menu/Menu";
import { Permissions } from "@/constants/permissions";
import api from "@/services/api";
import userStore from "@/store/userStore/userStore";
import T from "@/translations";
import { mediaLabel } from "../helpers";

/** Secondary actions stay reachable on touchscreens without covering the thumbnail. */
const AgentPreviewActions: Component<{
	media: Media;
}> = (props) => {
	// ----------------------------------------
	// State & Hooks
	const requestDownload = api.media.useRequestDownload();

	// ----------------------------------------
	// Memos
	const name = createMemo(() => mediaLabel(props.media));
	const canRead = createMemo(
		() => userStore.get.hasPermission([Permissions.MediaRead]).all,
	);

	// ----------------------------------------
	// Render
	return (
		<Menu.Root placement="bottom-end">
			<Menu.Trigger
				variant="outline"
				size="xs"
				shape="circle"
				class="reveal-actions"
				aria-label={T()("common.actions.options.for", { name: name() })}
			>
				<TbOutlineDots size={14} />
			</Menu.Trigger>
			<Menu.Content>
				<Menu.Item
					icon={<TbOutlineLink size={14} />}
					onSelect={() => void copyValue(props.media.url)}
				>
					{T()("agent.preview.copy.link")}
					<Show when={!props.media.public}>
						<span class="mt-0.5 block text-xs whitespace-normal text-muted">
							{T()("agent.preview.copy.link.private")}
						</span>
					</Show>
				</Menu.Item>
				<Show when={canRead()}>
					<Menu.Item
						icon={<TbOutlineDownload size={14} />}
						loading={requestDownload.action.isPending}
						disabled={requestDownload.action.isPending}
						onSelect={() =>
							requestDownload.action.mutate({ id: props.media.id })
						}
					>
						{T()("common.download")}
					</Menu.Item>
				</Show>
			</Menu.Content>
		</Menu.Root>
	);
};

export default AgentPreviewActions;
