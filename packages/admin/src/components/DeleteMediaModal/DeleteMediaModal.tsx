import type { Accessor, Component } from "solid-js";
import Modal from "@/components/Modal/Modal";
import api from "@/services/api";
import T from "@/translations";

interface DeleteMediaProps {
	id: Accessor<number | undefined>;
	name: string;
	onSuccess: (_id: number) => void;
	state: {
		open: boolean;
		setOpen: (_open: boolean) => void;
	};
}

const DeleteMediaModal: Component<DeleteMediaProps> = (props) => {
	// ----------------------------------------
	// Mutations
	const deleteMedia = api.media.useDeleteSingle({
		onSuccess: (id) => {
			props.onSuccess(id);
			props.state.setOpen(false);
		},
	});

	// ------------------------------
	// Render
	return (
		<Modal.Confirm
			open={props.state.open}
			onOpenChange={props.state.setOpen}
			title={T()("modals.common.delete.media.title")}
			description={T()("modals.common.delete.media.description", {
				name: props.name,
			})}
			confirmLabel={T()("common.delete")}
			loading={deleteMedia.action.isPending}
			error={deleteMedia.errors()?.message}
			onConfirm={() => {
				const id = props.id();
				if (id === undefined) return;
				deleteMedia.action.mutate({
					id,
				});
			}}
			onCancel={() => {
				props.state.setOpen(false);
				deleteMedia.reset();
			}}
		/>
	);
};

export default DeleteMediaModal;
