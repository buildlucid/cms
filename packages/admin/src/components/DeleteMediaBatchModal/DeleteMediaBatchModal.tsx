import { type Component, createMemo, createSignal, Show } from "solid-js";
import Checkbox from "@/components/Checkbox/Checkbox";
import Modal from "@/components/Modal/Modal";
import api from "@/services/api";
import T from "@/translations";

interface DeleteMediaBatchProps {
	onSuccess: () => void;
	ids: number[];
	folderIds: number[];
	folderName?: string;
	state: {
		open: boolean;
		setOpen: (_open: boolean) => void;
	};
}

const DeleteMediaBatchModal: Component<DeleteMediaBatchProps> = (props) => {
	// ----------------------------------------
	// State
	const [recursiveMedia, setRecursiveMedia] = createSignal(false);

	// ----------------------------------------
	// Mutations
	const deleteMediaBatch = api.media.useDeleteBatch({
		onSuccess: () => {
			props.state.setOpen(false);
			props.onSuccess();
			setRecursiveMedia(false);
		},
	});

	// ----------------------------------------
	// Memos
	const description = createMemo(() => {
		if (props.folderName !== undefined) {
			return T()("modals.common.delete.media.folder.description", {
				name: props.folderName,
			});
		}
		const files = props.ids.length;
		const folders = props.folderIds.length;
		if (folders === 0) {
			return T()("modals.common.delete.media.files", { count: files });
		}
		if (files === 0) {
			return T()("modals.common.delete.media.folders", { count: folders });
		}
		return T()("modals.common.delete.media.batch.description", {
			files: T()("media.files.count", { count: files }),
			folders: T()("media.folders.count", { count: folders }),
		});
	});

	// ------------------------------
	// Render
	return (
		<Modal.Confirm
			open={props.state.open}
			onOpenChange={props.state.setOpen}
			title={
				props.folderName !== undefined
					? T()("modals.common.delete.media.folder.title")
					: T()("modals.common.delete.media.batch.title")
			}
			description={description()}
			confirmLabel={T()("common.delete")}
			loading={deleteMediaBatch.action.isPending}
			error={deleteMediaBatch.errors()?.message}
			onConfirm={() => {
				deleteMediaBatch.action.mutate({
					body: {
						folderIds: props.folderIds,
						mediaIds: props.ids,
						recursiveMedia: recursiveMedia(),
					},
				});
			}}
			onCancel={() => {
				props.state.setOpen(false);
				deleteMediaBatch.reset();
				setRecursiveMedia(false);
			}}
		>
			<Show when={props.folderIds.length > 0}>
				<div class="bg-card p-3 rounded-md border border-border">
					<Checkbox
						id="recursiveMedia"
						value={recursiveMedia()}
						onChange={setRecursiveMedia}
						name="recursiveMedia"
						label={T()("media.folders.delete.recursive.label")}
						disabled={deleteMediaBatch.action.isPending}
						description={T()("media.folders.delete.recursive.description")}
					/>
				</div>
			</Show>
		</Modal.Confirm>
	);
};

export default DeleteMediaBatchModal;
