import type { Accessor, Component } from "solid-js";
import Modal from "@/components/Modal/Modal";
import api from "@/services/api";
import T from "@/translations";

interface DeleteMediaPermanentlyProps {
	id: Accessor<number | undefined>;
	name: string;
	onSuccess: (_id: number) => void;
	state: {
		open: boolean;
		setOpen: (_open: boolean) => void;
	};
}

const DeleteMediaPermanentlyModal: Component<DeleteMediaPermanentlyProps> = (
	props,
) => {
	// ----------------------------------------
	// Mutations
	const deleteMediaPermanently = api.media.useDeleteSinglePermanently({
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
			title={T()("modals.common.delete.media.permanently.title")}
			description={T()("modals.common.delete.media.permanently.description", {
				name: props.name,
			})}
			confirmLabel={T()("actions.delete.permanently")}
			loading={deleteMediaPermanently.action.isPending}
			error={deleteMediaPermanently.errors()?.message}
			onConfirm={() => {
				const id = props.id();
				if (id === undefined) return;
				deleteMediaPermanently.action.mutate({
					id,
				});
			}}
			onCancel={() => {
				props.state.setOpen(false);
				deleteMediaPermanently.reset();
			}}
		/>
	);
};

export default DeleteMediaPermanentlyModal;
