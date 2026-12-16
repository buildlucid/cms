import { Dialog } from "@kobalte/core/dialog";
import { createMemo, type ParentComponent, Show } from "solid-js";
import AgentToolPanel from "@/components/AgentToolPanel/AgentToolPanel";
import type { AgentChatView } from "@/hooks/useAgentChatView/useAgentChatView";
import {
	preventDialogDismiss,
	useDialogFocus,
} from "@/hooks/useDialogFocus/useDialogFocus";
import { LayerContext, useLayer } from "@/hooks/useLayer/useLayer";
import { usePageScrollPin } from "@/hooks/usePageScrollPin/usePageScrollPin";
import T from "@/translations";

/**
 * Opens a chat's selected tool call, or a transcript row's panel, over the
 * chat when it is too narrow for a sidebar. Rows portal their panels in
 * through `ref`; closing deselects them.
 */
const AgentDetailsDialog: ParentComponent<{
	/** Optional card from the chat menu in place of a transcript selection. */
	card?: { label: string; onClose: () => void };
	view: AgentChatView;
	conversationId?: string;
	ref: (element: HTMLElement) => void;
}> = (props) => {
	// ----------------------------------------
	// State & Hooks
	const parentLayer = useLayer();

	// ----------------------------------------
	// Memos
	const open = createMemo(
		() => props.card !== undefined || props.view.selectedId() !== undefined,
	);
	const focus = useDialogFocus({
		get open() {
			return open();
		},
	});
	//* On the page, share the drawer layer so a routine drawer opened next is on top.
	const layer = createMemo(() => (parentLayer ? parentLayer() + 20 : 40));

	// ----------------------------------------
	// Effects
	usePageScrollPin(open);

	// ----------------------------------------
	// Render
	return (
		<Dialog
			open={open()}
			onOpenChange={(next) => {
				if (next) return;
				if (props.card) props.card.onClose();
				else props.view.setSelectedId(undefined);
			}}
		>
			<Dialog.Portal>
				<Dialog.Overlay
					class="dialog-overlay cursor-pointer bg-overlay transition-colors"
					style={{ "z-index": layer() }}
				/>
				<div class="fixed inset-0" style={{ "z-index": layer() }}>
					<Dialog.Content
						data-agent-details
						onPointerDownOutside={preventDialogDismiss}
						onOpenAutoFocus={focus.onOpenAutoFocus}
						onCloseAutoFocus={focus.onCloseAutoFocus}
						aria-label={props.card?.label ?? T()("agent.details.label")}
						class="pointer-events-none! flex h-full overflow-y-auto overscroll-contain p-4 outline-hidden data-closed:invisible data-expanded:animate-modal-show"
					>
						<LayerContext value={layer}>
							<div
								ref={props.ref}
								class="pointer-events-auto m-auto flex w-full max-w-2xl flex-col gap-4"
							>
								<Show when={props.card}>{props.children}</Show>
								<Show when={!props.card && props.conversationId} keyed>
									{(id) => (
										<Show when={props.view.selectedTool()}>
											{(tool) => (
												<AgentToolPanel
													conversationId={id}
													messageId={tool().messageId}
													part={tool().part}
													retried={props.view
														.retriedTools()
														.has(tool().part.id)}
													detailsOpen={true}
													onClose={() => props.view.setSelectedId(undefined)}
												/>
											)}
										</Show>
									)}
								</Show>
							</div>
						</LayerContext>
					</Dialog.Content>
				</div>
			</Dialog.Portal>
		</Dialog>
	);
};

export default AgentDetailsDialog;
