import { type Component, createMemo } from "solid-js";
import Modal from "@/components/Modal/Modal";
import type { MediaMove } from "@/hooks/useMediaGrid/useMediaGrid";
import api from "@/services/api";
import T from "@/translations";

const MoveToFolderModal: Component<{
	move?: MediaMove;
	onSuccess: (_mode: MediaMove["mode"], _id: number) => void;
	onClose: () => void;
}> = (props) => {
	// ----------------------------------------
	// Mutations
	const moveMedia = api.media.useMoveFolder({
		onSuccess: (id) => {
			props.onSuccess("media", id);
			props.onClose();
		},
	});
	const updateFolder = api.mediaFolders.useUpdateSingle({
		onSuccess: (id) => {
			props.onSuccess("folder", id);
			props.onClose();
		},
	});

	// ----------------------------------------
	// Memos
	const isMedia = createMemo(() => props.move?.mode === "media");
	const isLoading = createMemo(
		() => moveMedia.action.isPending || updateFolder.action.isPending,
	);
	const errorMessage = createMemo(
		() => moveMedia.errors()?.message || updateFolder.errors()?.message,
	);

	// ----------------------------------------
	// Handlers
	const onConfirm = () => {
		const move = props.move;
		if (!move) return;
		if (move.mode === "media") {
			moveMedia.action.mutate({
				id: move.itemId,
				body: { folderId: move.target.id },
			});
		} else {
			updateFolder.action.mutate({
				id: move.itemId,
				body: { parentFolderId: move.target.id },
			});
		}
	};

	// ----------------------------------------
	// Render
	return (
		<Modal.Confirm
			open={props.move !== undefined}
			onOpenChange={(open) => {
				if (!open) props.onClose();
			}}
			title={
				isMedia()
					? T()("modals.common.move.media.title")
					: T()("modals.common.move.folder.title")
			}
			description={T()(
				isMedia()
					? "modals.common.move.media.description"
					: "modals.common.move.folder.description",
				{ folder: props.move?.target.title ?? "" },
			)}
			confirmLabel={T()("common.move")}
			confirmVariant="primary"
			loading={isLoading()}
			error={errorMessage()}
			onConfirm={onConfirm}
			onCancel={() => {
				props.onClose();
				moveMedia.reset();
				updateFolder.reset();
			}}
		/>
	);
};

export default MoveToFolderModal;
